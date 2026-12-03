import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { calculateConsultationQuote } from "@/lib/consultationPricing";
import { getInrToUsdRate } from "@/lib/fxRate";
import {
  createPayPalOrder,
  isPayPalConfigured,
  mapPayPalIssueToUserMessage,
  PayPalApiError,
} from "@/lib/paypal";
import {
  createAppointmentRecord,
  getAppointmentById,
  updateAppointmentRecord,
} from "@/lib/appointmentStore";

const createOrderSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Please enter a valid email address"),
  phone: z.string().trim().min(7, "Please enter a valid phone number").max(25),
  birthDetails: z.string().trim().min(2, "Date & time of birth is required").max(200),
  birthPlace: z.string().trim().min(2, "Place of birth is required").max(200),
  date: z.string().trim().min(1, "Preferred appointment date is required"),
  time: z.string().trim().min(1, "Preferred time slot is required"),
  serviceId: z.string().trim().optional(),
  consultationType: z.string().trim().optional(),
  propertyAreaSqFt: z.union([z.number(), z.string()]).optional().nullable(),
  message: z.string().trim().max(2000).optional().nullable(),
  existingAppointmentId: z.string().trim().optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

function isDateInPast(dateStr: string): boolean {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const check = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  // Allow 1-day global timezone tolerance (UTC-12 to UTC+14)
  const now = new Date();
  const minAllowed = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  return check < minAllowed;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!isPayPalConfigured()) {
    return res.status(503).json({
      error: "PayPal payment gateway is not configured yet. Please add PayPal Sandbox/Live API keys in .env.",
      code: "PAYPAL_NOT_CONFIGURED",
    });
  }

  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || "Invalid booking details provided.",
      issues: parsed.error.issues,
    });
  }

  const input = parsed.data;

  if (!input.serviceId && !input.consultationType) {
    return res.status(400).json({ error: "Please select a consultation service." });
  }

  if (isDateInPast(input.date)) {
    return res.status(400).json({ error: "Selected appointment date cannot be in the past." });
  }

  let appointmentId: string | null = null;

  try {
    // 1. Fetch authoritative consultation service from Supabase
    const { data: allServices, error: serviceErr } = await supabaseAdmin
      .from("consultations")
      .select("*");

    if (serviceErr || !allServices) {
      console.error("Failed to fetch consultations:", serviceErr);
      return res.status(500).json({ error: "Unable to verify consultation service pricing." });
    }

    const service = allServices.find(
      (s: any) =>
        (input.serviceId && (s.id === input.serviceId || s.custom_id === input.serviceId)) ||
        (input.consultationType && s.name === input.consultationType)
    );

    if (!service) {
      return res.status(404).json({ error: "Selected consultation service was not found." });
    }

    // 2. Compute authoritative quote on the server
    const fx = await getInrToUsdRate();
    const numericArea =
      input.propertyAreaSqFt !== undefined &&
      input.propertyAreaSqFt !== null &&
      input.propertyAreaSqFt !== ""
        ? Number(input.propertyAreaSqFt)
        : undefined;

    const quote = calculateConsultationQuote({
      priceText: service.price,
      areaSqFt: numericArea,
      inrToUsdRate: fx.rate,
    });

    if (!quote.isValid) {
      return res.status(400).json({ error: quote.error || "Invalid service pricing." });
    }

    // 3. Create or reuse pending appointment in Supabase BEFORE creating PayPal order
    if (input.existingAppointmentId) {
      const existing = await getAppointmentById(input.existingAppointmentId);
      if (existing) {
        if (existing.payment_status === "completed") {
          return res.status(409).json({
            error: "Payment for this consultation booking has already been completed.",
            code: "ALREADY_PAID",
            appointmentId: existing.id,
          });
        }

        const updated = await updateAppointmentRecord(existing.id, {
          name: input.name,
          email: input.email,
          phone: input.phone,
          birth_details: input.birthDetails,
          birth_place: input.birthPlace,
          date: input.date,
          time: input.time,
          consultation_id: service.id,
          consultation_type: service.name,
          property_area_sqft: quote.areaSqFt ?? null,
          message: input.message || null,
          amount_inr: quote.baseInr,
          gst_inr: quote.gstInr,
          total_inr: quote.totalInr,
          amount_usd: quote.amountUsd,
          exchange_rate: quote.exchangeRate,
          payment_status: "pending",
          payment_failure_reason: null,
        });
        appointmentId = updated.id;
      }
    }

    if (!appointmentId) {
      const created = await createAppointmentRecord({
        name: input.name,
        email: input.email,
        phone: input.phone,
        birth_details: input.birthDetails,
        birth_place: input.birthPlace,
        date: input.date,
        time: input.time,
        consultation_id: service.id,
        consultation_type: service.name,
        property_area_sqft: quote.areaSqFt ?? null,
        message: input.message || null,
        amount_inr: quote.baseInr,
        gst_inr: quote.gstInr,
        total_inr: quote.totalInr,
        amount_usd: quote.amountUsd,
        exchange_rate: quote.exchangeRate,
        currency: "USD",
        payment_provider: "paypal",
        payment_status: "pending",
      });
      appointmentId = created.id;
    }

    if (!appointmentId) {
      throw new Error("Appointment creation failed to return an ID.");
    }

    // 4. Create PayPal order with server-computed USD amount
    const areaSuffix = quote.areaSqFt ? ` (${quote.areaSqFt} sq.ft.)` : "";
    const description = `Vedic Intuition: ${service.name}${areaSuffix} | ₹${quote.totalInr.toLocaleString("en-IN")}`;
    const requestId = input.idempotencyKey
      ? `${appointmentId}-${input.idempotencyKey}`.slice(0, 108)
      : `${appointmentId}-${crypto.randomUUID()}`.slice(0, 108);

    const order = await createPayPalOrder({
      amountUsd: quote.amountUsd,
      description,
      appointmentId,
      requestId,
    });

    await updateAppointmentRecord(appointmentId, {
      paypal_order_id: order.id,
      payment_status: "pending",
    });

    return res.status(200).json({
      orderId: order.id,
      appointmentId,
      quote,
      serviceName: service.name,
    });
  } catch (error: any) {
    console.error("Error in POST /api/paypal/create-order:", error);

    const isPayPalErr = error instanceof PayPalApiError;
    const userMessage = isPayPalErr
      ? mapPayPalIssueToUserMessage(error.issue, error.message)
      : "Failed to initialize PayPal checkout. Please try again.";

    if (appointmentId) {
      await updateAppointmentRecord(appointmentId, {
        payment_status: "failed",
        payment_failure_reason: userMessage,
      }).catch((e) => console.error("Failed to record appointment failure state:", e));
    }

    return res.status(isPayPalErr ? error.statusCode : 500).json({
      error: userMessage,
      code: isPayPalErr ? error.issue : "ORDER_CREATE_FAILED",
      appointmentId,
    });
  }
}
