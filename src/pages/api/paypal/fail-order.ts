import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { getAppointmentById, updateAppointmentRecord } from "@/lib/appointmentStore";

const failSchema = z.object({
  appointmentId: z.string().trim().min(1),
  orderId: z.string().trim().optional().nullable(),
  status: z.enum(["cancelled", "failed"]).default("failed"),
  reason: z.string().trim().max(500).optional(),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = failSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid failure payload" });
  }

  const { appointmentId, orderId, status, reason } = parsed.data;

  try {
    const existing = await getAppointmentById(appointmentId);
    if (!existing) {
      return res.status(404).json({ error: "Appointment not found" });
    }

    // Never overwrite an already completed payment!
    if (existing.payment_status === "completed") {
      return res.status(200).json({ ignored: true, appointment: existing });
    }

    const updated = await updateAppointmentRecord(appointmentId, {
      payment_status: status,
      paypal_order_id: orderId ?? existing.paypal_order_id ?? null,
      payment_failure_reason:
        reason || (status === "cancelled" ? "Payment cancelled by customer" : "Payment failed"),
    });

    return res.status(200).json({ success: true, appointment: updated });
  } catch (error: any) {
    console.error("Error in POST /api/paypal/fail-order:", error);
    return res.status(500).json({ error: "Failed to record payment failure state" });
  }
}

