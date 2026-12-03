module.exports = [
"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[externals]/zod [external] (zod, esm_import)", ((__turbopack_context__) => {
"use strict";

return __turbopack_context__.a(async (__turbopack_handle_async_dependencies__, __turbopack_async_result__) => { try {

const mod = await __turbopack_context__.y("zod");

__turbopack_context__.n(mod);
__turbopack_async_result__();
} catch(e) { __turbopack_async_result__(e); } }, true);}),
"[externals]/@supabase/supabase-js [external] (@supabase/supabase-js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("@supabase/supabase-js", () => require("@supabase/supabase-js"));

module.exports = mod;
}),
"[project]/src/lib/supabase-admin.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "supabaseAdmin",
    ()=>supabaseAdmin
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f40$supabase$2f$supabase$2d$js__$5b$external$5d$__$2840$supabase$2f$supabase$2d$js$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/@supabase/supabase-js [external] (@supabase/supabase-js, cjs)");
;
// This client uses the service role key and bypasses RLS
// ONLY use this in API routes, NEVER expose to the client
const supabaseUrl = ("TURBOPACK compile-time value", "https://muvycgcnmqdhgivrjpry.supabase.co");
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error("Missing Supabase environment variables");
}
const supabaseAdmin = (0, __TURBOPACK__imported__module__$5b$externals$5d2f40$supabase$2f$supabase$2d$js__$5b$external$5d$__$2840$supabase$2f$supabase$2d$js$2c$__cjs$29$__["createClient"])(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});
}),
"[project]/src/lib/appointmentStore.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "createAppointmentRecord",
    ()=>createAppointmentRecord,
    "extractExpectedUsdFromAppointment",
    ()=>extractExpectedUsdFromAppointment,
    "findAppointmentByPayPalOrderId",
    ()=>findAppointmentByPayPalOrderId,
    "getAppointmentById",
    ()=>getAppointmentById,
    "updateAppointmentRecord",
    ()=>updateAppointmentRecord
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-admin.ts [api] (ecmascript)");
;
function isMissingColumnError(error) {
    const code = error?.code;
    const msg = String(error?.message || "");
    return code === "42703" || code === "PGRST204" || /column .* does not exist/i.test(msg) || /Could not find the '.*' column/i.test(msg);
}
function buildCompactFallbackMessage(payload) {
    const parts = [];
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
async function createAppointmentRecord(payload) {
    const fullInsert = {
        ...payload,
        status: "pending",
        updated_at: new Date().toISOString()
    };
    const { data, error } = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").insert([
        fullInsert
    ]).select().single();
    if (!error) return data;
    if (!isMissingColumnError(error)) {
        throw error;
    }
    console.warn("Appointments table missing extended PayPal columns; falling back to core columns. Run migrations/add_paypal_to_appointments.sql.", error.message);
    // Fallback with core columns (pre-migration compatibility)
    const fallbackInsert = {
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
            amountUsd: payload.amount_usd
        }),
        status: "pending",
        payment_status: payload.payment_status
    };
    const retry = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").insert([
        fallbackInsert
    ]).select().single();
    if (!retry.error) return retry.data;
    // Even minimal fallback if payment_status isn't present in an older table
    if (isMissingColumnError(retry.error)) {
        delete fallbackInsert.payment_status;
        const minRetry = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").insert([
            fallbackInsert
        ]).select().single();
        if (minRetry.error) throw minRetry.error;
        return minRetry.data;
    }
    throw retry.error;
}
async function updateAppointmentRecord(appointmentId, updates) {
    const fullUpdate = {
        ...updates,
        updated_at: new Date().toISOString()
    };
    const { data, error } = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").update(fullUpdate).eq("id", appointmentId).select().single();
    if (!error) return data;
    if (!isMissingColumnError(error)) {
        throw error;
    }
    console.warn("Appointments table missing extended PayPal columns during update; falling back.", error.message);
    // Try core + razorpay fallback columns if present
    const existing = await getAppointmentById(appointmentId);
    const fallbackUpdate = {};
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
        failureReason: updates.payment_failure_reason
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
    const retry = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").update(fallbackUpdate).eq("id", appointmentId).select().single();
    if (!retry.error) return retry.data;
    if (isMissingColumnError(retry.error)) {
        delete fallbackUpdate.razorpay_order_id;
        delete fallbackUpdate.razorpay_payment_id;
        const minRetry = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").update(fallbackUpdate).eq("id", appointmentId).select().single();
        if (minRetry.error) throw minRetry.error;
        return minRetry.data;
    }
    throw retry.error;
}
async function getAppointmentById(appointmentId) {
    const { data, error } = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").select("*").eq("id", appointmentId).maybeSingle();
    if (error) throw error;
    return data;
}
async function findAppointmentByPayPalOrderId(orderId) {
    const { data, error } = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").select("*").eq("paypal_order_id", orderId).maybeSingle();
    if (!error) return data;
    if (isMissingColumnError(error)) {
        const fallback = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("appointments").select("*").eq("razorpay_order_id", orderId).maybeSingle();
        if (!fallback.error) return fallback.data;
    }
    return null;
}
function extractExpectedUsdFromAppointment(appointment) {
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
}),
"[project]/src/pages/api/paypal/fail-order.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

return __turbopack_context__.a(async (__turbopack_handle_async_dependencies__, __turbopack_async_result__) => { try {

__turbopack_context__.s([
    "default",
    ()=>handler
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__ = __turbopack_context__.i("[externals]/zod [external] (zod, esm_import)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/appointmentStore.ts [api] (ecmascript)");
var __turbopack_async_dependencies__ = __turbopack_handle_async_dependencies__([
    __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__
]);
[__TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__] = __turbopack_async_dependencies__.then ? (await __turbopack_async_dependencies__)() : __turbopack_async_dependencies__;
;
;
const failSchema = __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].object({
    appointmentId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(1),
    orderId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().optional().nullable(),
    status: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].enum([
        "cancelled",
        "failed"
    ]).default("failed"),
    reason: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().max(500).optional()
});
async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }
    const parsed = failSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({
            error: "Invalid failure payload"
        });
    }
    const { appointmentId, orderId, status, reason } = parsed.data;
    try {
        const existing = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getAppointmentById"])(appointmentId);
        if (!existing) {
            return res.status(404).json({
                error: "Appointment not found"
            });
        }
        // Never overwrite an already completed payment!
        if (existing.payment_status === "completed") {
            return res.status(200).json({
                ignored: true,
                appointment: existing
            });
        }
        const updated = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointmentId, {
            payment_status: status,
            paypal_order_id: orderId ?? existing.paypal_order_id ?? null,
            payment_failure_reason: reason || (status === "cancelled" ? "Payment cancelled by customer" : "Payment failed")
        });
        return res.status(200).json({
            success: true,
            appointment: updated
        });
    } catch (error) {
        console.error("Error in POST /api/paypal/fail-order:", error);
        return res.status(500).json({
            error: "Failed to record payment failure state"
        });
    }
}
__turbopack_async_result__();
} catch(e) { __turbopack_async_result__(e); } }, false);}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__b34d53bb._.js.map