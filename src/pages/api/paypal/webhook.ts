import type { NextApiRequest, NextApiResponse } from "next";
import {
  getPayPalOrder,
  isPayPalConfigured,
  verifyPayPalWebhookSignature,
} from "@/lib/paypal";
import {
  findAppointmentByPayPalOrderId,
  getAppointmentById,
  updateAppointmentRecord,
} from "@/lib/appointmentStore";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!isPayPalConfigured()) {
    return res.status(503).json({ error: "PayPal not configured" });
  }

  const event = req.body;
  if (!event || !event.event_type) {
    return res.status(400).json({ error: "Invalid PayPal webhook payload" });
  }

  try {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID;
    if (webhookId) {
      const isValid = await verifyPayPalWebhookSignature({
        authAlgo: String(req.headers["paypal-auth-algo"] || ""),
        certUrl: String(req.headers["paypal-cert-url"] || ""),
        transmissionId: String(req.headers["paypal-transmission-id"] || ""),
        transmissionSig: String(req.headers["paypal-transmission-sig"] || ""),
        transmissionTime: String(req.headers["paypal-transmission-time"] || ""),
        webhookEvent: event,
        webhookId,
      });

      if (!isValid) {
        console.warn("Invalid PayPal webhook signature rejected:", event.id);
        return res.status(401).json({ error: "Invalid webhook signature" });
      }
    }

    const resource = event.resource || {};
    const orderId: string | undefined =
      resource?.supplementary_data?.related_ids?.order_id ||
      (event.event_type.startsWith("CHECKOUT.ORDER.") ? resource?.id : undefined);
    const customId: string | undefined =
      resource?.custom_id || resource?.purchase_units?.[0]?.custom_id;

    let appointment = customId ? await getAppointmentById(customId) : null;
    if (!appointment && orderId) {
      appointment = await findAppointmentByPayPalOrderId(orderId);
    }

    if (!appointment) {
      // Acknowledge cleanly so PayPal stops retrying for unrelated/unmatched events
      return res.status(200).json({ received: true, matched: false });
    }

    // Authoritative server-to-server check against PayPal Orders API when orderId is available
    let authoritativeCapture: any = null;
    let authoritativeOrder: any = null;
    if (orderId) {
      authoritativeOrder = await getPayPalOrder(orderId).catch(() => null);
      authoritativeCapture =
        authoritativeOrder?.purchase_units?.[0]?.payments?.captures?.[0] || null;
    }

    switch (event.event_type) {
      case "PAYMENT.CAPTURE.COMPLETED": {
        const captureStatus = authoritativeCapture?.status || resource?.status;
        if (captureStatus === "COMPLETED") {
          await updateAppointmentRecord(appointment.id, {
            payment_status: "completed",
            paypal_order_id: orderId || appointment.paypal_order_id,
            paypal_capture_id: authoritativeCapture?.id || resource?.id || null,
            paypal_payer_email:
              authoritativeOrder?.payer?.email_address || appointment.paypal_payer_email || null,
            payment_failure_reason: null,
            paid_at: resource?.create_time || new Date().toISOString(),
          });
        }
        break;
      }

      case "PAYMENT.CAPTURE.PENDING": {
        if (appointment.payment_status !== "completed") {
          await updateAppointmentRecord(appointment.id, {
            payment_status: "pending_verification",
            paypal_order_id: orderId || appointment.paypal_order_id,
            paypal_capture_id: resource?.id || null,
            payment_failure_reason:
              resource?.status_details?.reason || "Pending PayPal review",
          });
        }
        break;
      }

      case "PAYMENT.CAPTURE.DENIED":
      case "PAYMENT.CAPTURE.DECLINED": {
        if (appointment.payment_status !== "completed") {
          await updateAppointmentRecord(appointment.id, {
            payment_status: "failed",
            paypal_order_id: orderId || appointment.paypal_order_id,
            paypal_capture_id: resource?.id || null,
            payment_failure_reason:
              resource?.status_details?.reason || `Webhook event: ${event.event_type}`,
          });
        }
        break;
      }

      case "PAYMENT.CAPTURE.REFUNDED":
      case "PAYMENT.CAPTURE.REVERSED": {
        await updateAppointmentRecord(appointment.id, {
          payment_status: "refunded",
          paypal_order_id: orderId || appointment.paypal_order_id,
          payment_failure_reason: `PayPal ${event.event_type.toLowerCase()}`,
        });
        break;
      }

      default:
        break;
    }

    return res.status(200).json({ received: true, matched: true, eventType: event.event_type });
  } catch (error: any) {
    console.error("Error processing PayPal webhook:", error);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
}

