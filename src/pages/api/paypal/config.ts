import type { NextApiRequest, NextApiResponse } from "next";
import { getInrToUsdRate } from "@/lib/fxRate";
import {
  getPayPalAccessToken,
  getPayPalClientId,
  isPayPalConfigured,
  PayPalApiError,
} from "@/lib/paypal";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const fx = await getInrToUsdRate();
    const hasKeys = isPayPalConfigured();
    const clientId = hasKeys ? getPayPalClientId() : "";
    const env =
      (process.env.PAYPAL_ENV || "sandbox").toLowerCase() === "live"
        ? "live"
        : "sandbox";

    let configured = hasKeys;
    let configError: string | null = null;

    if (!hasKeys) {
      configError =
        "Add PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_ENV=sandbox to your .env file to enable PayPal checkout.";
    } else {
      try {
        await getPayPalAccessToken();
      } catch (err: any) {
        configured = false;
        if (err instanceof PayPalApiError && err.statusCode === 401) {
          configError =
            "PayPal rejected your PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET (401 invalid_client). Make sure the full ~80-character Sandbox Client ID and Secret are in .env and restart the dev server.";
        } else {
          configError =
            err?.message || "Unable to verify PayPal API credentials on the server.";
        }
      }
    }

    return res.status(200).json({
      configured,
      configError,
      clientId: configured ? clientId : "",
      env,
      currency: "USD",
      fx,
    });
  } catch (error: any) {
    console.error("Error in GET /api/paypal/config:", error);
    return res.status(500).json({ error: "Failed to load payment configuration" });
  }
}
