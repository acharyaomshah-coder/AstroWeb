import { supabaseAdmin } from "@/lib/supabase-admin";

export interface AppointmentCreatePayload {
  name: string;
  email: string;
  phone: string;
  birth_details: string;
  birth_place: string;
  date: string;
  time: string;
  consultation_id: string;
  consultation_type: string;
  property_area_sqft?: number | null;
  message?: string | null;
  amount_inr: number;
  gst_inr: number;
  total_inr: number;
  amount_usd: number;
  exchange_rate: number;
  currency: string;
  payment_provider: string;
  payment_status: string;
}

export interface AppointmentPaymentUpdate {
  payment_status?: string;
  paypal_order_id?: string | null;
  paypal_capture_id?: string | null;
  paypal_payer_email?: string | null;
  payment_failure_reason?: string | null;
  paid_at?: string | null;
  amount_inr?: number;
  gst_inr?: number;
  total_inr?: number;
  amount_usd?: number;
  exchange_rate?: number;
  property_area_sqft?: number | null;
  consultation_id?: string;
  consultation_type?: string;
  date?: string;
  time?: string;
  name?: string;
  email?: string;
  phone?: string;
  birth_details?: string;
  birth_place?: string;
  message?: string | null;
}

function isMissingColumnError(error: any): boolean {
  const code = error?.code;
  const msg = String(error?.message || "");
  return (
    code === "42703" ||
    code === "PGRST204" ||
    /column .* does not exist/i.test(msg) ||
    /Could not find the '.*' column/i.test(msg)
  );
}

function buildCompactFallbackMessage(payload: {
  originalMessage?: string | null;
  birthDetails?: string | null;
  birthPlace?: string | null;
  areaSqFt?: number | null;
  totalInr?: number;
  amountUsd?: number;
  paypalOrderId?: string | null;
  paypalCaptureId?: string | null;
  failureReason?: string | null;
}): string {
  const parts: string[] = [];
  if (payload.originalMessage) parts.push(payload.originalMessage);
  if (payload.birthDetails) parts.push(`Birth: ${payload.birthDetails}`);
  if (payload.birthPlace) parts.push(`Place: ${payload.birthPlace}`);
  if (payload.areaSqFt) parts.push(`Area: ${payload.areaSqFt} sq.ft`);
  if (payload.totalInr !== undefined && payload.amountUsd !== undefined) {
    parts.push(`Fee: ₹${payload.totalInr} ($${payload.amountUsd.toFixed(2)} USD)`);
  }
  if (payload.paypalOrderId) parts.push(`PayPal Order: ${payload.paypalOrderId}`);
  if (payload.paypalCaptureId) parts.push(`PayPal Capture: ${payload.paypalCaptureId}`);
  if (payload.failureReason) parts.push(`Payment Note: ${payload.failureReason}`);
  return parts.join(" | ");
}

export async function createAppointmentRecord(payload: AppointmentCreatePayload) {
  const fullInsert = {
    ...payload,
    status: "pending",
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabaseAdmin
    .from("appointments")
    .insert([fullInsert])
    .select()
    .single();

  if (!error) return data;

  if (!isMissingColumnError(error)) {
    throw error;
  }

  console.warn(
    "Appointments table missing extended PayPal columns; falling back to core columns. Run migrations/add_paypal_to_appointments.sql.",
    error.message
  );

  // Fallback with core columns (pre-migration compatibility)
  const fallbackInsert: Record<string, any> = {
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    date: payload.date,
    time: payload.time,
    consultation_type: payload.consultation_type,
    message: buildCompactFallbackMessage({
      originalMessage: payload.message,
      birthDetails: payload.birth_details,
      birthPlace: payload.birth_place,
      areaSqFt: payload.property_area_sqft,
      totalInr: payload.total_inr,
      amountUsd: payload.amount_usd,
    }),
    status: "pending",
    payment_status: payload.payment_status,
  };

  const retry = await supabaseAdmin
    .from("appointments")
    .insert([fallbackInsert])
    .select()
    .single();

  if (!retry.error) return retry.data;

  // Even minimal fallback if payment_status isn't present in an older table
  if (isMissingColumnError(retry.error)) {
    delete fallbackInsert.payment_status;
    const minRetry = await supabaseAdmin
      .from("appointments")
      .insert([fallbackInsert])
      .select()
      .single();
    if (minRetry.error) throw minRetry.error;
    return minRetry.data;
  }

  throw retry.error;
}

export async function updateAppointmentRecord(
  appointmentId: string,
  updates: AppointmentPaymentUpdate
) {
  const fullUpdate = {
    ...updates,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabaseAdmin
    .from("appointments")
    .update(fullUpdate)
    .eq("id", appointmentId)
    .select()
    .single();

  if (!error) return data;

  if (!isMissingColumnError(error)) {
    throw error;
  }

  console.warn(
    "Appointments table missing extended PayPal columns during update; falling back.",
    error.message
  );

  // Try core + razorpay fallback columns if present
  const existing = await getAppointmentById(appointmentId);
  const fallbackUpdate: Record<string, any> = {};

  if (updates.payment_status) fallbackUpdate.payment_status = updates.payment_status;
  if (updates.consultation_type) fallbackUpdate.consultation_type = updates.consultation_type;
  if (updates.date) fallbackUpdate.date = updates.date;
  if (updates.time) fallbackUpdate.time = updates.time;
  if (updates.name) fallbackUpdate.name = updates.name;
  if (updates.email) fallbackUpdate.email = updates.email;
  if (updates.phone) fallbackUpdate.phone = updates.phone;

  const extraMeta = buildCompactFallbackMessage({
    originalMessage: updates.message ?? existing?.message,
    birthDetails: updates.birth_details,
    birthPlace: updates.birth_place,
    areaSqFt: updates.property_area_sqft,
    totalInr: updates.total_inr,
    amountUsd: updates.amount_usd,
    paypalOrderId: updates.paypal_order_id,
    paypalCaptureId: updates.paypal_capture_id,
    failureReason: updates.payment_failure_reason,
  });

  if (extraMeta) {
    fallbackUpdate.message = extraMeta;
  }
  if (updates.paypal_order_id !== undefined) {
    fallbackUpdate.razorpay_order_id = updates.paypal_order_id;
  }
  if (updates.paypal_capture_id !== undefined) {
    fallbackUpdate.razorpay_payment_id = updates.paypal_capture_id;
  }

  const retry = await supabaseAdmin
    .from("appointments")
    .update(fallbackUpdate)
    .eq("id", appointmentId)
    .select()
    .single();

  if (!retry.error) return retry.data;

  if (isMissingColumnError(retry.error)) {
    delete fallbackUpdate.razorpay_order_id;
    delete fallbackUpdate.razorpay_payment_id;
    const minRetry = await supabaseAdmin
      .from("appointments")
      .update(fallbackUpdate)
      .eq("id", appointmentId)
      .select()
      .single();
    if (minRetry.error) throw minRetry.error;
    return minRetry.data;
  }

  throw retry.error;
}

export async function getAppointmentById(appointmentId: string) {
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .select("*")
    .eq("id", appointmentId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findAppointmentByPayPalOrderId(orderId: string) {
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .select("*")
    .eq("paypal_order_id", orderId)
    .maybeSingle();

  if (!error) return data;

  if (isMissingColumnError(error)) {
    const fallback = await supabaseAdmin
      .from("appointments")
      .select("*")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();
    if (!fallback.error) return fallback.data;
  }

  return null;
}

export function extractExpectedUsdFromAppointment(appointment: any): number | null {
  if (appointment?.amount_usd !== undefined && appointment?.amount_usd !== null) {
    const val = Number(appointment.amount_usd);
    if (Number.isFinite(val) && val > 0) return val;
  }

  // Fallback parse from message if pre-migration
  const msg = String(appointment?.message || "");
  const match = msg.match(/\$([0-9]+(?:\.[0-9]{1,2})?)\s*USD/i);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }

  return null;
}

