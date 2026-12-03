const DEFAULT_FALLBACK_INR_PER_USD = 86;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CachedRate {
  rate: number;
  source: "env" | "live" | "fallback";
  fetchedAt: number;
}

let cachedRate: CachedRate | null = null;

async function fetchWithTimeout(url: string, timeoutMs = 3000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function getInrToUsdRate(): Promise<{
  rate: number;
  source: "env" | "live" | "fallback";
  approxInrPerUsd: number;
}> {
  // Allow explicit override in .env (e.g. PAYPAL_INR_TO_USD_RATE=0.0116)
  const envRateRaw = process.env.PAYPAL_INR_TO_USD_RATE;
  if (envRateRaw) {
    const parsed = Number(envRateRaw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return {
        rate: Number(parsed.toFixed(6)),
        source: "env",
        approxInrPerUsd: Number((1 / parsed).toFixed(2)),
      };
    }
  }

  const now = Date.now();
  if (cachedRate && now - cachedRate.fetchedAt < CACHE_TTL_MS) {
    return {
      rate: cachedRate.rate,
      source: cachedRate.source,
      approxInrPerUsd: Number((1 / cachedRate.rate).toFixed(2)),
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
        cachedRate = { rate: normalized, source: "live", fetchedAt: now };
        return {
          rate: normalized,
          source: "live",
          approxInrPerUsd: Number((1 / normalized).toFixed(2)),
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
        cachedRate = { rate: normalized, source: "live", fetchedAt: now };
        return {
          rate: normalized,
          source: "live",
          approxInrPerUsd: Number((1 / normalized).toFixed(2)),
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
    fetchedAt: now - (CACHE_TTL_MS - 5 * 60 * 1000), // retry live in 5 mins
  };

  return {
    rate: fallbackRate,
    source: "fallback",
    approxInrPerUsd: Number(fallbackPerUsd.toFixed(2)),
  };
}

