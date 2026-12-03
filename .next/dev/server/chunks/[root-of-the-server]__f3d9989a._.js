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
"[externals]/crypto [external] (crypto, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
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
"[project]/src/lib/consultationPricing.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "calculateConsultationQuote",
    ()=>calculateConsultationQuote,
    "parseConsultationPrice",
    ()=>parseConsultationPrice,
    "roundCurrency",
    ()=>roundCurrency
]);
function roundCurrency(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function parseConsultationPrice(priceText) {
    if (!priceText || typeof priceText !== "string") {
        return null;
    }
    const normalized = priceText.trim();
    const isPerSqFt = /\b(?:sq\.?\s*ft|sqft)\b|\/\s*sq/i.test(normalized);
    // Extract first numeric price value (supports commas like 20,000 or decimals like 3000.50)
    const amountMatch = normalized.match(/(\d[\d,]*(?:\.\d+)?)/);
    if (!amountMatch) {
        return null;
    }
    const unitPriceInr = Number(amountMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(unitPriceInr) || unitPriceInr <= 0) {
        return null;
    }
    let gstRatePercent = 0;
    if (/gst/i.test(normalized)) {
        const gstMatch = normalized.match(/(\d+(?:\.\d+)?)\s*%\s*gst/i) || normalized.match(/(\d+(?:\.\d+)?)\s*%/i);
        gstRatePercent = gstMatch ? Number(gstMatch[1]) : 18;
        if (!Number.isFinite(gstRatePercent) || gstRatePercent < 0 || gstRatePercent > 100) {
            gstRatePercent = 18;
        }
    }
    return {
        isPerSqFt,
        unitPriceInr,
        gstRatePercent
    };
}
function calculateConsultationQuote(params) {
    const { priceText, areaSqFt, inrToUsdRate } = params;
    const parsed = parseConsultationPrice(priceText);
    if (!parsed) {
        return {
            isValid: false,
            error: "Unable to determine consultation price. Please contact support.",
            isPerSqFt: false,
            unitPriceInr: 0,
            baseInr: 0,
            gstRatePercent: 0,
            gstInr: 0,
            totalInr: 0,
            exchangeRate: inrToUsdRate,
            amountUsd: 0,
            currency: "USD"
        };
    }
    let validatedArea;
    let baseInr = parsed.unitPriceInr;
    if (parsed.isPerSqFt) {
        const numericArea = typeof areaSqFt === "number" ? areaSqFt : Number(areaSqFt);
        if (!Number.isFinite(numericArea) || numericArea < 1) {
            return {
                isValid: false,
                error: "Please enter a valid property area in sq. ft. (minimum 1 sq. ft.).",
                isPerSqFt: true,
                unitPriceInr: parsed.unitPriceInr,
                baseInr: 0,
                gstRatePercent: parsed.gstRatePercent,
                gstInr: 0,
                totalInr: 0,
                exchangeRate: inrToUsdRate,
                amountUsd: 0,
                currency: "USD"
            };
        }
        if (numericArea > 1_000_000) {
            return {
                isValid: false,
                error: "Property area cannot exceed 1,000,000 sq. ft. For larger sites, please contact us directly.",
                isPerSqFt: true,
                unitPriceInr: parsed.unitPriceInr,
                baseInr: 0,
                gstRatePercent: parsed.gstRatePercent,
                gstInr: 0,
                totalInr: 0,
                exchangeRate: inrToUsdRate,
                amountUsd: 0,
                currency: "USD"
            };
        }
        validatedArea = Math.round(numericArea);
        baseInr = roundCurrency(parsed.unitPriceInr * validatedArea);
    } else {
        baseInr = roundCurrency(parsed.unitPriceInr);
    }
    const gstInr = roundCurrency(baseInr * (parsed.gstRatePercent / 100));
    const totalInr = roundCurrency(baseInr + gstInr);
    if (!Number.isFinite(inrToUsdRate) || inrToUsdRate <= 0) {
        return {
            isValid: false,
            error: "Invalid exchange rate configuration.",
            isPerSqFt: parsed.isPerSqFt,
            unitPriceInr: parsed.unitPriceInr,
            areaSqFt: validatedArea,
            baseInr,
            gstRatePercent: parsed.gstRatePercent,
            gstInr,
            totalInr,
            exchangeRate: 0,
            amountUsd: 0,
            currency: "USD"
        };
    }
    const amountUsd = Math.max(0.01, roundCurrency(totalInr * inrToUsdRate));
    return {
        isValid: true,
        isPerSqFt: parsed.isPerSqFt,
        unitPriceInr: parsed.unitPriceInr,
        areaSqFt: validatedArea,
        baseInr,
        gstRatePercent: parsed.gstRatePercent,
        gstInr,
        totalInr,
        exchangeRate: Number(inrToUsdRate.toFixed(6)),
        amountUsd,
        currency: "USD"
    };
}
}),
"[project]/src/lib/fxRate.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "getInrToUsdRate",
    ()=>getInrToUsdRate
]);
const DEFAULT_FALLBACK_INR_PER_USD = 86;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedRate = null;
async function fetchWithTimeout(url, timeoutMs = 3000) {
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            signal: controller.signal
        });
    } finally{
        clearTimeout(timer);
    }
}
async function getInrToUsdRate() {
    // Allow explicit override in .env (e.g. PAYPAL_INR_TO_USD_RATE=0.0116)
    const envRateRaw = process.env.PAYPAL_INR_TO_USD_RATE;
    if (envRateRaw) {
        const parsed = Number(envRateRaw);
        if (Number.isFinite(parsed) && parsed > 0) {
            return {
                rate: Number(parsed.toFixed(6)),
                source: "env",
                approxInrPerUsd: Number((1 / parsed).toFixed(2))
            };
        }
    }
    const now = Date.now();
    if (cachedRate && now - cachedRate.fetchedAt < CACHE_TTL_MS) {
        return {
            rate: cachedRate.rate,
            source: cachedRate.source,
            approxInrPerUsd: Number((1 / cachedRate.rate).toFixed(2))
        };
    }
    // Try primary FX endpoint
    try {
        const res = await fetchWithTimeout("https://open.er-api.com/v6/latest/INR", 3000);
        if (res.ok) {
            const json = await res.json();
            const usd = Number(json?.rates?.USD);
            if (Number.isFinite(usd) && usd > 0.001 && usd < 0.1) {
                const normalized = Number(usd.toFixed(6));
                cachedRate = {
                    rate: normalized,
                    source: "live",
                    fetchedAt: now
                };
                return {
                    rate: normalized,
                    source: "live",
                    approxInrPerUsd: Number((1 / normalized).toFixed(2))
                };
            }
        }
    } catch (err) {
        console.warn("Primary INR->USD rate fetch failed, trying backup:", err);
    }
    // Try backup FX endpoint (Frankfurter / ECB)
    try {
        const res = await fetchWithTimeout("https://api.frankfurter.app/latest?from=INR&to=USD", 3000);
        if (res.ok) {
            const json = await res.json();
            const usd = Number(json?.rates?.USD);
            if (Number.isFinite(usd) && usd > 0.001 && usd < 0.1) {
                const normalized = Number(usd.toFixed(6));
                cachedRate = {
                    rate: normalized,
                    source: "live",
                    fetchedAt: now
                };
                return {
                    rate: normalized,
                    source: "live",
                    approxInrPerUsd: Number((1 / normalized).toFixed(2))
                };
            }
        }
    } catch (err) {
        console.warn("Backup INR->USD rate fetch failed, using fallback rate:", err);
    }
    const fallbackPerUsd = Number(process.env.PAYPAL_FALLBACK_INR_PER_USD) || DEFAULT_FALLBACK_INR_PER_USD;
    const fallbackRate = Number((1 / fallbackPerUsd).toFixed(6));
    cachedRate = {
        rate: fallbackRate,
        source: "fallback",
        fetchedAt: now - (CACHE_TTL_MS - 5 * 60 * 1000)
    };
    return {
        rate: fallbackRate,
        source: "fallback",
        approxInrPerUsd: Number(fallbackPerUsd.toFixed(2))
    };
}
}),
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
"[project]/src/pages/api/paypal/create-order.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

return __turbopack_context__.a(async (__turbopack_handle_async_dependencies__, __turbopack_async_result__) => { try {

__turbopack_context__.s([
    "default",
    ()=>handler
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__ = __turbopack_context__.i("[externals]/zod [external] (zod, esm_import)");
var __TURBOPACK__imported__module__$5b$externals$5d2f$crypto__$5b$external$5d$__$28$crypto$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/crypto [external] (crypto, cjs)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-admin.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$consultationPricing$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/consultationPricing.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$fxRate$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/fxRate.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/paypal.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/appointmentStore.ts [api] (ecmascript)");
var __turbopack_async_dependencies__ = __turbopack_handle_async_dependencies__([
    __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__
]);
[__TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__] = __turbopack_async_dependencies__.then ? (await __turbopack_async_dependencies__)() : __turbopack_async_dependencies__;
;
;
;
;
;
;
;
const createOrderSchema = __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].object({
    name: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(2, "Full name must be at least 2 characters").max(120),
    email: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().email("Please enter a valid email address"),
    phone: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(7, "Please enter a valid phone number").max(25),
    birthDetails: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(2, "Date & time of birth is required").max(200),
    birthPlace: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(2, "Place of birth is required").max(200),
    date: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(1, "Preferred appointment date is required"),
    time: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().min(1, "Preferred time slot is required"),
    serviceId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().optional(),
    consultationType: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().optional(),
    propertyAreaSqFt: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].union([
        __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].number(),
        __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string()
    ]).optional().nullable(),
    message: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().max(2000).optional().nullable(),
    existingAppointmentId: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().optional().nullable(),
    idempotencyKey: __TURBOPACK__imported__module__$5b$externals$5d2f$zod__$5b$external$5d$__$28$zod$2c$__esm_import$29$__["z"].string().trim().max(120).optional()
});
function isDateInPast(dateStr) {
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return false;
    const check = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    // Allow 1-day global timezone tolerance (UTC-12 to UTC+14)
    const now = new Date();
    const minAllowed = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
    return check < minAllowed;
}
async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["isPayPalConfigured"])()) {
        return res.status(503).json({
            error: "PayPal payment gateway is not configured yet. Please add PayPal Sandbox/Live API keys in .env.",
            code: "PAYPAL_NOT_CONFIGURED"
        });
    }
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        return res.status(400).json({
            error: firstIssue?.message || "Invalid booking details provided.",
            issues: parsed.error.issues
        });
    }
    const input = parsed.data;
    if (!input.serviceId && !input.consultationType) {
        return res.status(400).json({
            error: "Please select a consultation service."
        });
    }
    if (isDateInPast(input.date)) {
        return res.status(400).json({
            error: "Selected appointment date cannot be in the past."
        });
    }
    let appointmentId = null;
    try {
        // 1. Fetch authoritative consultation service from Supabase
        const { data: allServices, error: serviceErr } = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$admin$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["supabaseAdmin"].from("consultations").select("*");
        if (serviceErr || !allServices) {
            console.error("Failed to fetch consultations:", serviceErr);
            return res.status(500).json({
                error: "Unable to verify consultation service pricing."
            });
        }
        const service = allServices.find((s)=>input.serviceId && (s.id === input.serviceId || s.custom_id === input.serviceId) || input.consultationType && s.name === input.consultationType);
        if (!service) {
            return res.status(404).json({
                error: "Selected consultation service was not found."
            });
        }
        // 2. Compute authoritative quote on the server
        const fx = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$fxRate$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getInrToUsdRate"])();
        const numericArea = input.propertyAreaSqFt !== undefined && input.propertyAreaSqFt !== null && input.propertyAreaSqFt !== "" ? Number(input.propertyAreaSqFt) : undefined;
        const quote = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$consultationPricing$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["calculateConsultationQuote"])({
            priceText: service.price,
            areaSqFt: numericArea,
            inrToUsdRate: fx.rate
        });
        if (!quote.isValid) {
            return res.status(400).json({
                error: quote.error || "Invalid service pricing."
            });
        }
        // 3. Create or reuse pending appointment in Supabase BEFORE creating PayPal order
        if (input.existingAppointmentId) {
            const existing = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getAppointmentById"])(input.existingAppointmentId);
            if (existing) {
                if (existing.payment_status === "completed") {
                    return res.status(409).json({
                        error: "Payment for this consultation booking has already been completed.",
                        code: "ALREADY_PAID",
                        appointmentId: existing.id
                    });
                }
                const updated = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(existing.id, {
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
                    payment_failure_reason: null
                });
                appointmentId = updated.id;
            }
        }
        if (!appointmentId) {
            const created = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["createAppointmentRecord"])({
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
                payment_status: "pending"
            });
            appointmentId = created.id;
        }
        if (!appointmentId) {
            throw new Error("Appointment creation failed to return an ID.");
        }
        // 4. Create PayPal order with server-computed USD amount
        const areaSuffix = quote.areaSqFt ? ` (${quote.areaSqFt} sq.ft.)` : "";
        const description = `Vedic Intuition: ${service.name}${areaSuffix} | ₹${quote.totalInr.toLocaleString("en-IN")}`;
        const requestId = input.idempotencyKey ? `${appointmentId}-${input.idempotencyKey}`.slice(0, 108) : `${appointmentId}-${__TURBOPACK__imported__module__$5b$externals$5d2f$crypto__$5b$external$5d$__$28$crypto$2c$__cjs$29$__["default"].randomUUID()}`.slice(0, 108);
        const order = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["createPayPalOrder"])({
            amountUsd: quote.amountUsd,
            description,
            appointmentId,
            requestId
        });
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointmentId, {
            paypal_order_id: order.id,
            payment_status: "pending"
        });
        return res.status(200).json({
            orderId: order.id,
            appointmentId,
            quote,
            serviceName: service.name
        });
    } catch (error) {
        console.error("Error in POST /api/paypal/create-order:", error);
        const isPayPalErr = error instanceof __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["PayPalApiError"];
        const userMessage = isPayPalErr ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["mapPayPalIssueToUserMessage"])(error.issue, error.message) : "Failed to initialize PayPal checkout. Please try again.";
        if (appointmentId) {
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$appointmentStore$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["updateAppointmentRecord"])(appointmentId, {
                payment_status: "failed",
                payment_failure_reason: userMessage
            }).catch((e)=>console.error("Failed to record appointment failure state:", e));
        }
        return res.status(isPayPalErr ? error.statusCode : 500).json({
            error: userMessage,
            code: isPayPalErr ? error.issue : "ORDER_CREATE_FAILED",
            appointmentId
        });
    }
}
__turbopack_async_result__();
} catch(e) { __turbopack_async_result__(e); } }, false);}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__f3d9989a._.js.map