import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyAdminRequest } from "@/lib/serverAuth";

const statusSchema = z.object({
  status: z.enum(["pending", "accepted", "declined", "completed"]),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PATCH") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await verifyAdminRequest(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ error: "Admin authorization required" });
  }

  const { id } = req.query;
  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Invalid appointment ID" });
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid appointment status" });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from("appointments")
      .update({ status: parsed.data.status })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("Error updating appointment status:", error);
      return res.status(500).json({ error: "Failed to update appointment status" });
    }

    return res.status(200).json(data);
  } catch (error) {
    console.error("Error in PATCH /api/appointments/[id]/status:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}

