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
"[project]/src/lib/paypal.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "PayPalApiError",
    ()=>PayPalApiError,
    "capturePayPalOrder",
    ()=>capturePayPalOrder,
    "createPayPalOrder",
    ()=>createPayPalOrder,
    "getPayPalAccessToken",
    ()=>getPayPalAccessToken,
    "getPayPalBaseUrl",
    ()=>getPayPalBaseUrl,
    "getPayPalClientId",
    ()=>getPayPalClientId,
    "getPayPalClientSecret",
    ()=>getPayPalClientSecret,
    "getPayPalOrder",
    ()=>getPayPalOrder,
    "isPayPalConfigured",
    ()=>isPayPalConfigured,
    "mapPayPalIssueToUserMessage",
    ()=>mapPayPalIssueToUserMessage,
    "verifyPayPalWebhookSignature",
    ()=>verifyPayPalWebhookSignature
]);
const PAYPAL_SANDBOX_BASE = "https://api-m.sandbox.paypal.com";
const PAYPAL_LIVE_BASE = "https://api-m.paypal.com";
function getPayPalBaseUrl() {
    const env = (process.env.PAYPAL_ENV || "sandbox").toLowerCase();
    return env === "live" || env === "production" ? PAYPAL_LIVE_BASE : PAYPAL_SANDBOX_BASE;
}
function getPayPalClientId() {
    return process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "";
}
function getPayPalClientSecret() {
    return process.env.PAYPAL_CLIENT_SECRET || "";
}
function isPayPalConfigured() {
    return Boolean(getPayPalClientId() && getPayPalClientSecret());
}
class PayPalApiError extends Error {
    statusCode;
    issue;
    debugId;
    details;
    constructor(message, statusCode = 500, opts){
        super(message);
        this.name = "PayPalApiError";
        this.statusCode = statusCode;
        this.issue = opts?.issue;
        this.debugId = opts?.debugId;
        this.details = opts?.details;
    }
}
let tokenCache = null;
async function getPayPalAccessToken() {
    const clientId = getPayPalClientId();
    const clientSecret = getPayPalClientSecret();
    if (!clientId || !clientSecret) {
        throw new PayPalApiError("PayPal API credentials are not configured on the server.", 503, {
            issue: "PAYPAL_NOT_CONFIGURED"
        });
    }
    const now = Date.now();
    if (tokenCache && now < tokenCache.expiresAt) {
        return tokenCache.accessToken;
    }
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const baseUrl = getPayPalBaseUrl();
    const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
        method: "POST",
        headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: "grant_type=client_credentials"
    });
    const data = await res.json().catch(()=>({}));
    if (!res.ok || !data.access_token) {
        throw new PayPalApiError(data.error_description || "Failed to authenticate with PayPal.", res.status || 502, {
            issue: data.error || "OAUTH_ERROR",
            debugId: res.headers.get("paypal-debug-id") || undefined,
            details: data
        });
    }
    const expiresInMs = Math.max(60, Number(data.expires_in || 3200) - 60) * 1000;
    tokenCache = {
        accessToken: data.access_token,
        expiresAt: now + expiresInMs
    };
    return data.access_token;
}
function extractPayPalErrorInfo(data, fallbackMessage) {
    const firstDetail = Array.isArray(data?.details) ? data.details[0] : undefined;
    const issue = firstDetail?.issue || data?.name;
    const message = firstDetail?.description || data?.message || data?.error_description || fallbackMessage;
    return {
        issue,
        message
    };
}
async function createPayPalOrder(params) {
    const token = await getPayPalAccessToken();
    const baseUrl = getPayPalBaseUrl();
    const formattedValue = params.amountUsd.toFixed(2);
    const res = await fetch(`${baseUrl}/v2/checkout/orders`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "PayPal-Request-Id": params.requestId,
            Prefer: "return=representation"
        },
        body: JSON.stringify({
            intent: "CAPTURE",
            purchase_units: [
                {
                    reference_id: params.appointmentId,
                    custom_id: params.appointmentId,
                    description: params.description.slice(0, 127),
                    amount: {
                        currency_code: "USD",
                        value: formattedValue
                    }
                }
            ],
            application_context: {
                brand_name: "Vedic Intuition",
                landing_page: "NO_PREFERENCE",
                shipping_preference: "NO_SHIPPING",
                user_action: "PAY_NOW"
            }
        })
    });
    const data = await res.json().catch(()=>({}));
    if (!res.ok || !data?.id) {
        const { issue, message } = extractPayPalErrorInfo(data, "Failed to create PayPal order.");
        throw new PayPalApiError(message, res.status || 502, {
            issue,
            debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
            details: data
        });
    }
    return data;
}
async function getPayPalOrder(orderId) {
    const token = await getPayPalAccessToken();
    const baseUrl = getPayPalBaseUrl();
    const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });
    const data = await res.json().catch(()=>({}));
    if (!res.ok || !data?.id) {
        const { issue, message } = extractPayPalErrorInfo(data, "Failed to retrieve PayPal order.");
        throw new PayPalApiError(message, res.status || 502, {
            issue,
            debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
            details: data
        });
    }
    return data;
}
async function capturePayPalOrder(orderId, requestId) {
    const token = await getPayPalAccessToken();
    const baseUrl = getPayPalBaseUrl();
    const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "PayPal-Request-Id": requestId,
            Prefer: "return=representation"
        }
    });
    const data = await res.json().catch(()=>({}));
    if (!res.ok) {
        const { issue, message } = extractPayPalErrorInfo(data, "Failed to capture PayPal payment.");
        throw new PayPalApiError(message, res.status || 502, {
            issue,
            debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
            details: data
        });
    }
    return data;
}
async function verifyPayPalWebhookSignature(params) {
    const token = await getPayPalAccessToken();
    const baseUrl = getPayPalBaseUrl();
    const res = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            auth_algo: params.authAlgo,
            cert_url: params.certUrl,
            transmission_id: params.transmissionId,
            transmission_sig: params.transmissionSig,
            transmission_time: params.transmissionTime,
            webhook_id: params.webhookId,
            webhook_event: params.webhookEvent
        })
    });
    const data = await res.json().catch(()=>({}));
    return res.ok && data?.verification_status === "SUCCESS";
}
function mapPayPalIssueToUserMessage(issue, fallback) {
    switch(issue){
        case "INSTRUMENT_DECLINED":
            return "Your card or funding method was declined. Please choose another payment method in PayPal and try again.";
        case "INSUFFICIENT_FUNDS":
            return "Insufficient funds in the selected payment method. Please try another card or account.";
        case "PAYER_CANNOT_PAY":
            return "This PayPal account or card cannot complete this transaction. Please try another payment method.";
        case "PAYER_ACTION_REQUIRED":
            return "Additional verification is required by your bank or PayPal. Please complete the prompt and try again.";
        case "ORDER_ALREADY_CAPTURED":
            return "This payment has already been captured.";
        case "ORDER_EXPIRED":
        case "ORDER_NOT_APPROVED":
            return "Your PayPal session expired or was not approved. Please start the payment again.";
        case "TRANSACTION_REFUSED":
            return "The transaction was declined by the payment processor. Please try a different card or PayPal balance.";
        case "PAYPAL_NOT_CONFIGURED":
            return "PayPal payment gateway is not configured yet. Please add Sandbox/Live API keys or contact support.";
        default:
            return fallback || "Payment could not be completed. No funds were captured — please try again.";
    }
}
}),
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
"[project]/src/pages/api/paypal/capture-order.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

return __turbopack_context__.a(async (__turbopack_handle_async_dependencies__, __turbopack_async_result__) => { try {

__turbopack_context__.s([
    "default",
    ()=>handler
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__ = __turbopack_context__.i("[externals]/zod [external] (zod, esm_import)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/paypal.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/appointmentStore.ts [api] (ecmascript)");
var __turbopack_async_dependencies__ = __turbopack_handle_async_dependencies__([
    __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__
]);
[__TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__] = __turbopack_async_dependencies__.then ? (await __turbopack_async_dependencies__)() : __turbopack_async_dependencies__;
;
;
;
const captureSchema = __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].object({
    orderId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(5, "Valid PayPal order ID is required"),
    appointmentId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().optional()
});
async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["isPayPalConfigured"])()) {
        return res.status(503).json({
            error: "PayPal is not configured on the server.",
            code: "PAYPAL_NOT_CONFIGURED"
        });
    }
    const parsed = captureSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({
            error: parsed.error.issues[0]?.message || "Invalid capture payload."
        });
    }
    const { orderId, appointmentId: bodyAppointmentId } = parsed.data;
    let appointment = null;
    try {
        appointment = bodyAppointmentId ? await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getAppointmentById"])(bodyAppointmentId) : await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["findAppointmentByPayPalOrderId"])(orderId);
        if (!appointment) {
            return res.status(404).json({
                error: "Booking record not found for this PayPal order.",
                code: "APPOINTMENT_NOT_FOUND"
            });
        }
        if (appointment.paypal_order_id && appointment.paypal_order_id !== orderId) {
            return res.status(400).json({
                error: "PayPal order ID mismatch for this booking.",
                code: "ORDER_MISMATCH"
            });
        }
        // Idempotency: already completed
        if (appointment.payment_status === "completed") {
            return res.status(200).json({
                success: true,
                alreadyCaptured: true,
                status: "completed",
                captureId: appointment.paypal_capture_id || null,
                appointment
            });
        }
        // Inspect order status first so we handle already-captured or unapproved orders cleanly
        let orderData = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getPayPalOrder"])(orderId);
        if (orderData.status === "APPROVED") {
            try {
                orderData = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["capturePayPalOrder"])(orderId, `capture-${orderId}`);
            } catch (captureErr) {
                if (captureErr instanceof __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["PayPalApiError"] && captureErr.issue === "ORDER_ALREADY_CAPTURED") {
                    orderData = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getPayPalOrder"])(orderId);
                } else {
                    throw captureErr;
                }
            }
        } else if (orderData.status !== "COMPLETED") {
            const reason = `PayPal order cannot be captured in status: ${orderData.status}`;
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "failed",
                payment_failure_reason: reason
            });
            return res.status(400).json({
                success: false,
                status: "failed",
                error: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["mapPayPalIssueToUserMessage"])("ORDER_NOT_APPROVED", reason),
                code: "ORDER_NOT_APPROVED",
                appointmentId: appointment.id
            });
        }
        const purchaseUnit = orderData?.purchase_units?.[0];
        const capture = purchaseUnit?.payments?.captures?.[0];
        if (!capture) {
            const reason = "PayPal did not return a capture record for this order.";
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "failed",
                payment_failure_reason: reason
            });
            return res.status(400).json({
                success: false,
                status: "failed",
                error: reason,
                appointmentId: appointment.id
            });
        }
        // Server-side amount & currency verification
        const expectedUsd = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["extractExpectedUsdFromAppointment"])(appointment);
        const capturedCurrency = capture?.amount?.currency_code;
        const capturedValue = Number(capture?.amount?.value);
        if (capturedCurrency !== "USD" || !Number.isFinite(capturedValue) || expectedUsd !== null && Math.abs(capturedValue - expectedUsd) > 0.01) {
            const reason = `Payment amount verification failed (expected $${expectedUsd} USD, received ${capturedValue} ${capturedCurrency}).`;
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "failed",
                paypal_order_id: orderId,
                paypal_capture_id: capture.id || null,
                payment_failure_reason: reason
            });
            return res.status(400).json({
                success: false,
                status: "failed",
                error: reason,
                code: "AMOUNT_MISMATCH",
                appointmentId: appointment.id
            });
        }
        const payerEmail = orderData?.payer?.email_address || null;
        if (capture.status === "COMPLETED") {
            const updated = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "completed",
                paypal_order_id: orderId,
                paypal_capture_id: capture.id,
                paypal_payer_email: payerEmail,
                payment_failure_reason: null,
                paid_at: capture.create_time || new Date().toISOString()
            });
            return res.status(200).json({
                success: true,
                status: "completed",
                captureId: capture.id,
                payerEmail,
                appointment: updated
            });
        }
        if (capture.status === "PENDING") {
            const pendingReason = capture?.status_details?.reason || "Payment is pending review by PayPal (e.g. eCheck or security check).";
            const updated = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "pending_verification",
                paypal_order_id: orderId,
                paypal_capture_id: capture.id,
                paypal_payer_email: payerEmail,
                payment_failure_reason: pendingReason
            });
            return res.status(202).json({
                success: false,
                pending: true,
                status: "pending_verification",
                captureId: capture.id,
                error: pendingReason,
                appointment: updated
            });
        }
        const declineReason = capture?.status_details?.reason || `PayPal capture ended with status: ${capture.status}`;
        const updated = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
            payment_status: "failed",
            paypal_order_id: orderId,
            paypal_capture_id: capture.id || null,
            paypal_payer_email: payerEmail,
            payment_failure_reason: declineReason
        });
        return res.status(402).json({
            success: false,
            status: "failed",
            error: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["mapPayPalIssueToUserMessage"])(capture?.status_details?.reason, declineReason),
            code: capture.status,
            appointment: updated
        });
    } catch (error) {
        console.error("Error in POST /api/paypal/capture-order:", error);
        const isPayPalErr = error instanceof __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["PayPalApiError"];
        const isInstrumentDeclined = isPayPalErr && error.issue === "INSTRUMENT_DECLINED";
        const userMessage = isPayPalErr ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["mapPayPalIssueToUserMessage"])(error.issue, error.message) : "Unexpected error while verifying payment with PayPal.";
        if (appointment?.id) {
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointment.id, {
                payment_status: "failed",
                paypal_order_id: orderId,
                payment_failure_reason: userMessage
            }).catch((e)=>console.error("Failed updating appointment after capture error:", e));
        }
        return res.status(isInstrumentDeclined ? 422 : isPayPalErr ? error.statusCode : 500).json({
            success: false,
            status: "failed",
            recoverable: isInstrumentDeclined,
            code: isPayPalErr ? error.issue : "CAPTURE_FAILED",
            error: userMessage,
            appointmentId: appointment?.id || null
        });
    }
}
__turbopack_async_result__();
} catch(e) { __turbopack_async_result__(e); } }, false);}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__c20eaff7._.js.map