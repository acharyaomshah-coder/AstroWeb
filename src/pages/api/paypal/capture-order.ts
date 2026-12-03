import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import {
  capturePayPalOrder,
  getPayPalOrder,
  isPayPalConfigured,
  mapPayPalIssueToUserMessage,
  PayPalApiError,
} from "@/lib/paypal";
import {
  extractExpectedUsdFromAppointment,
  findAppointmentByPayPalOrderId,
  getAppointmentById,
  updateAppointmentRecord,
} from "@/lib/appointmentStore";

const captureSchema = z.object({
  orderId: z.string().trim().min(5, "Valid PayPal order ID is required"),
  appointmentId: z.string().trim().optional(),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!isPayPalConfigured()) {
    return res.status(503).json({
      error: "PayPal is not configured on the server.",
      code: "PAYPAL_NOT_CONFIGURED",
    });
  }

  const parsed = captureSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid capture payload." });
  }

  const { orderId, appointmentId: bodyAppointmentId } = parsed.data;
  let appointment: any = null;

  try {
    appointment = bodyAppointmentId
      ? await getAppointmentById(bodyAppointmentId)
      : await findAppointmentByPayPalOrderId(orderId);

    if (!appointment) {
      return res.status(404).json({
        error: "Booking record not found for this PayPal order.",
        code: "APPOINTMENT_NOT_FOUND",
      });
    }

    if (appointment.paypal_order_id && appointment.paypal_order_id !== orderId) {
      return res.status(400).json({
        error: "PayPal order ID mismatch for this booking.",
        code: "ORDER_MISMATCH",
      });
    }

    // Idempotency: already completed
    if (appointment.payment_status === "completed") {
      return res.status(200).json({
        success: true,
        alreadyCaptured: true,
        status: "completed",
        captureId: appointment.paypal_capture_id || null,
        appointment,
      });
    }

    // Inspect order status first so we handle already-captured or unapproved orders cleanly
    let orderData = await getPayPalOrder(orderId);

    if (orderData.status === "APPROVED") {
      try {
        orderData = await capturePayPalOrder(orderId, `capture-${orderId}`);
      } catch (captureErr: any) {
        if (captureErr instanceof PayPalApiError && captureErr.issue === "ORDER_ALREADY_CAPTURED") {
          orderData = await getPayPalOrder(orderId);
        } else {
          throw captureErr;
        }
      }
    } else if (orderData.status !== "COMPLETED") {
      const reason = `PayPal order cannot be captured in status: ${orderData.status}`;
      await updateAppointmentRecord(appointment.id, {
        payment_status: "failed",
        payment_failure_reason: reason,
      });
      return res.status(400).json({
        success: false,
        status: "failed",
        error: mapPayPalIssueToUserMessage("ORDER_NOT_APPROVED", reason),
        code: "ORDER_NOT_APPROVED",
        appointmentId: appointment.id,
      });
    }

    const purchaseUnit = orderData?.purchase_units?.[0];
    const capture = purchaseUnit?.payments?.captures?.[0];

    if (!capture) {
      const reason = "PayPal did not return a capture record for this order.";
      await updateAppointmentRecord(appointment.id, {
        payment_status: "failed",
        payment_failure_reason: reason,
      });
      return res.status(400).json({
        success: false,
        status: "failed",
        error: reason,
        appointmentId: appointment.id,
      });
    }

    // Server-side amount & currency verification
    const expectedUsd = extractExpectedUsdFromAppointment(appointment);
    const capturedCurrency = capture?.amount?.currency_code;
    const capturedValue = Number(capture?.amount?.value);

    if (
      capturedCurrency !== "USD" ||
      !Number.isFinite(capturedValue) ||
      (expectedUsd !== null && Math.abs(capturedValue - expectedUsd) > 0.01)
    ) {
      const reason = `Payment amount verification failed (expected $${expectedUsd} USD, received ${capturedValue} ${capturedCurrency}).`;
      await updateAppointmentRecord(appointment.id, {
        payment_status: "failed",
        paypal_order_id: orderId,
        paypal_capture_id: capture.id || null,
        payment_failure_reason: reason,
      });
      return res.status(400).json({
        success: false,
        status: "failed",
        error: reason,
        code: "AMOUNT_MISMATCH",
        appointmentId: appointment.id,
      });
    }

    const payerEmail = orderData?.payer?.email_address || null;

    if (capture.status === "COMPLETED") {
      const updated = await updateAppointmentRecord(appointment.id, {
        payment_status: "completed",
        paypal_order_id: orderId,
        paypal_capture_id: capture.id,
        paypal_payer_email: payerEmail,
        payment_failure_reason: null,
        paid_at: capture.create_time || new Date().toISOString(),
      });

      return res.status(200).json({
        success: true,
        status: "completed",
        captureId: capture.id,
        payerEmail,
        appointment: updated,
      });
    }

    if (capture.status === "PENDING") {
      const pendingReason =
        capture?.status_details?.reason ||
        "Payment is pending review by PayPal (e.g. eCheck or security check).";
      const updated = await updateAppointmentRecord(appointment.id, {
        payment_status: "pending_verification",
        paypal_order_id: orderId,
        paypal_capture_id: capture.id,
        paypal_payer_email: payerEmail,
        payment_failure_reason: pendingReason,
      });

      return res.status(202).json({
        success: false,
        pending: true,
        status: "pending_verification",
        captureId: capture.id,
        error: pendingReason,
        appointment: updated,
      });
    }

    const declineReason =
      capture?.status_details?.reason || `PayPal capture ended with status: ${capture.status}`;
    const updated = await updateAppointmentRecord(appointment.id, {
      payment_status: "failed",
      paypal_order_id: orderId,
      paypal_capture_id: capture.id || null,
      paypal_payer_email: payerEmail,
      payment_failure_reason: declineReason,
    });

    return res.status(402).json({
      success: false,
      status: "failed",
      error: mapPayPalIssueToUserMessage(capture?.status_details?.reason, declineReason),
      code: capture.status,
      appointment: updated,
    });
  } catch (error: any) {
    console.error("Error in POST /api/paypal/capture-order:", error);

    const isPayPalErr = error instanceof PayPalApiError;
    const isInstrumentDeclined = isPayPalErr && error.issue === "INSTRUMENT_DECLINED";
    const userMessage = isPayPalErr
      ? mapPayPalIssueToUserMessage(error.issue, error.message)
      : "Unexpected error while verifying payment with PayPal.";

    if (appointment?.id) {
      await updateAppointmentRecord(appointment.id, {
        payment_status: "failed",
        paypal_order_id: orderId,
        payment_failure_reason: userMessage,
      }).catch((e) => console.error("Failed updating appointment after capture error:", e));
    }

    return res.status(isInstrumentDeclined ? 422 : isPayPalErr ? error.statusCode : 500).json({
      success: false,
      status: "failed",
      recoverable: isInstrumentDeclined,
      code: isPayPalErr ? error.issue : "CAPTURE_FAILED",
      error: userMessage,
      appointmentId: appointment?.id || null,
    });
  }
}

