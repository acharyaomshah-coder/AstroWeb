const PAYPAL_SANDBOX_BASE = "https://api-m.sandbox.paypal.com";
const PAYPAL_LIVE_BASE = "https://api-m.paypal.com";

export function getPayPalBaseUrl(): string {
  const env = (process.env.PAYPAL_ENV || "sandbox").toLowerCase();
  return env === "live" || env === "production" ? PAYPAL_LIVE_BASE : PAYPAL_SANDBOX_BASE;
}

export function getPayPalClientId(): string {
  return process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "";
}

export function getPayPalClientSecret(): string {
  return process.env.PAYPAL_CLIENT_SECRET || "";
}

export function isPayPalConfigured(): boolean {
  return Boolean(getPayPalClientId() && getPayPalClientSecret());
}

export class PayPalApiError extends Error {
  statusCode: number;
  issue?: string;
  debugId?: string;
  details?: any;

  constructor(
    message: string,
    statusCode = 500,
    opts?: { issue?: string; debugId?: string; details?: any }
  ) {
    super(message);
    this.name = "PayPalApiError";
    this.statusCode = statusCode;
    this.issue = opts?.issue;
    this.debugId = opts?.debugId;
    this.details = opts?.details;
  }
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: CachedToken | null = null;

export async function getPayPalAccessToken(): Promise<string> {
  const clientId = getPayPalClientId();
  const clientSecret = getPayPalClientSecret();

  if (!clientId || !clientSecret) {
    throw new PayPalApiError(
      "PayPal API credentials are not configured on the server.",
      503,
      { issue: "PAYPAL_NOT_CONFIGURED" }
    );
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
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.access_token) {
    throw new PayPalApiError(
      data.error_description || "Failed to authenticate with PayPal.",
      res.status || 502,
      {
        issue: data.error || "OAUTH_ERROR",
        debugId: res.headers.get("paypal-debug-id") || undefined,
        details: data,
      }
    );
  }

  const expiresInMs = Math.max(60, Number(data.expires_in || 3200) - 60) * 1000;
  tokenCache = {
    accessToken: data.access_token,
    expiresAt: now + expiresInMs,
  };

  return data.access_token;
}

function extractPayPalErrorInfo(data: any, fallbackMessage: string) {
  const firstDetail = Array.isArray(data?.details) ? data.details[0] : undefined;
  const issue = firstDetail?.issue || data?.name;
  const message =
    firstDetail?.description ||
    data?.message ||
    data?.error_description ||
    fallbackMessage;
  return { issue, message };
}

export async function createPayPalOrder(params: {
  amountUsd: number;
  description: string;
  appointmentId: string;
  requestId: string;
}) {
  const token = await getPayPalAccessToken();
  const baseUrl = getPayPalBaseUrl();
  const formattedValue = params.amountUsd.toFixed(2);

  const res = await fetch(`${baseUrl}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": params.requestId,
      Prefer: "return=representation",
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
            value: formattedValue,
          },
        },
      ],
      application_context: {
        brand_name: "Vedic Intuition",
        landing_page: "NO_PREFERENCE",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    const { issue, message } = extractPayPalErrorInfo(data, "Failed to create PayPal order.");
    throw new PayPalApiError(message, res.status || 502, {
      issue,
      debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
      details: data,
    });
  }

  return data;
}

export async function getPayPalOrder(orderId: string) {
  const token = await getPayPalAccessToken();
  const baseUrl = getPayPalBaseUrl();

  const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    const { issue, message } = extractPayPalErrorInfo(data, "Failed to retrieve PayPal order.");
    throw new PayPalApiError(message, res.status || 502, {
      issue,
      debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
      details: data,
    });
  }

  return data;
}

export async function capturePayPalOrder(orderId: string, requestId: string) {
  const token = await getPayPalAccessToken();
  const baseUrl = getPayPalBaseUrl();

  const res = await fetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "PayPal-Request-Id": requestId,
        Prefer: "return=representation",
      },
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { issue, message } = extractPayPalErrorInfo(data, "Failed to capture PayPal payment.");
    throw new PayPalApiError(message, res.status || 502, {
      issue,
      debugId: data?.debug_id || res.headers.get("paypal-debug-id") || undefined,
      details: data,
    });
  }

  return data;
}

export async function verifyPayPalWebhookSignature(params: {
  authAlgo: string;
  certUrl: string;
  transmissionId: string;
  transmissionSig: string;
  transmissionTime: string;
  webhookEvent: any;
  webhookId: string;
}): Promise<boolean> {
  const token = await getPayPalAccessToken();
  const baseUrl = getPayPalBaseUrl();

  const res = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      auth_algo: params.authAlgo,
      cert_url: params.certUrl,
      transmission_id: params.transmissionId,
      transmission_sig: params.transmissionSig,
      transmission_time: params.transmissionTime,
      webhook_id: params.webhookId,
      webhook_event: params.webhookEvent,
    }),
  });

  const data = await res.json().catch(() => ({}));
  return res.ok && data?.verification_status === "SUCCESS";
}

export function mapPayPalIssueToUserMessage(issue?: string, fallback?: string): string {
  switch (issue) {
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

