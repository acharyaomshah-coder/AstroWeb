import { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyAdminRequest } from "@/lib/serverAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    const auth = await verifyAdminRequest(req);
    if (!auth.isAdmin) {
      return res.status(401).json({ error: "Admin authorization required" });
    }

    try {
      const { data: appointments, error } = await supabaseAdmin
        .from("appointments")
        .select("*")
        .eq("payment_status", "completed")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching appointments:", error);
        return res.status(500).json({ error: "Failed to fetch appointments" });
      }

      const formattedAppointments = (appointments || []).map((apt: any) => ({
        id: apt.id,
        name: apt.name,
        email: apt.email,
        phone: apt.phone,
        birthDetails: apt.birth_details || null,
        birthPlace: apt.birth_place || null,
        date: apt.date,
        time: apt.time,
        consultationId: apt.consultation_id || null,
        consultationType: apt.consultation_type,
        propertyAreaSqFt: apt.property_area_sqft ?? null,
        message: apt.message,
        status: apt.status,
        paymentStatus: apt.payment_status || "pending",
        paymentProvider: apt.payment_provider || "paypal",
        amountInr: apt.amount_inr ?? null,
        gstInr: apt.gst_inr ?? null,
        totalInr: apt.total_inr ?? null,
        amountUsd: apt.amount_usd ?? null,
        currency: apt.currency || "USD",
        paypalOrderId: apt.paypal_order_id || apt.razorpay_order_id || null,
        paypalCaptureId: apt.paypal_capture_id || apt.razorpay_payment_id || null,
        paypalPayerEmail: apt.paypal_payer_email || null,
        paymentFailureReason: apt.payment_failure_reason || null,
        paidAt: apt.paid_at || null,
        createdAt: apt.created_at,
      }));

      return res.status(200).json(formattedAppointments);
    } catch (error) {
      console.error("Error in GET /api/appointments:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  if (req.method === "POST") {
    try {
      const { name, email, phone, date, time, consultationType, message } = req.body;

      if (!name || !email || !phone || !date || !time || !consultationType) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const { data, error } = await supabaseAdmin
        .from("appointments")
        .insert([
          {
            name,
            email,
            phone,
            date,
            time,
            consultation_type: consultationType,
            message: message || null,
            status: "pending",
            payment_status: "pending",
          },
        ])
        .select()
        .single();

      if (error) {
        console.error("Error creating appointment:", error);
        return res.status(500).json({ error: error.message || "Failed to create appointment" });
      }

      return res.status(201).json({
        id: data.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        date: data.date,
        time: data.time,
        consultationType: data.consultation_type,
        message: data.message,
        status: data.status,
        paymentStatus: data.payment_status,
        createdAt: data.created_at,
      });
    } catch (error: any) {
      console.error("Error in POST /api/appointments:", error);
      return res.status(500).json({ error: error.message || "Internal server error" });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
