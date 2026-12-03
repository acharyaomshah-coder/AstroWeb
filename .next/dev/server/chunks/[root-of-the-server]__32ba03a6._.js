module.exports = [
"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/pages-api-turbo.runtime.dev.js"));

module.exports = mod;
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
"[project]/src/pages/api/paypal/config.ts [api] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>handler
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$fxRate$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/fxRate.ts [api] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/paypal.ts [api] (ecmascript)");
;
;
async function handler(req, res) {
    if (req.method !== "GET") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }
    try {
        const fx = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$fxRate$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getInrToUsdRate"])();
        const hasKeys = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["isPayPalConfigured"])();
        const clientId = hasKeys ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getPayPalClientId"])() : "";
        const env = (process.env.PAYPAL_ENV || "sandbox").toLowerCase() === "live" ? "live" : "sandbox";
        let configured = hasKeys;
        let configError = null;
        if (!hasKeys) {
            configError = "Add PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_ENV=sandbox to your .env file to enable PayPal checkout.";
        } else {
            try {
                await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["getPayPalAccessToken"])();
            } catch (err) {
                configured = false;
                if (err instanceof __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$paypal$2e$ts__$5b$api$5d$__$28$ecmascript$29$__["PayPalApiError"] && err.statusCode === 401) {
                    configError = "PayPal rejected your PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET (401 invalid_client). Make sure the full ~80-character Sandbox Client ID and Secret are in .env and restart the dev server.";
                } else {
                    configError = err?.message || "Unable to verify PayPal API credentials on the server.";
                }
            }
        }
        return res.status(200).json({
            configured,
            configError,
            clientId: configured ? clientId : "",
            env,
            currency: "USD",
            fx
        });
    } catch (error) {
        console.error("Error in GET /api/paypal/config:", error);
        return res.status(500).json({
            error: "Failed to load payment configuration"
        });
    }
}
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__32ba03a6._.js.map