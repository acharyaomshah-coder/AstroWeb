export interface ParsedConsultationPrice {
  isPerSqFt: boolean;
  unitPriceInr: number;
  gstRatePercent: number;
  isGstIncluded: boolean;
}

export interface ConsultationQuote {
  isValid: boolean;
  error?: string;
  isPerSqFt: boolean;
  isGstIncluded: boolean;
  unitPriceInr: number;
  areaSqFt?: number;
  baseInr: number;
  gstRatePercent: number;
  gstInr: number;
  totalInr: number;
  exchangeRate: number;
  amountUsd: number;
  currency: "USD";
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function parseConsultationPrice(priceText: string): ParsedConsultationPrice | null {
  if (!priceText || typeof priceText !== "string") {
    return null;
  }

  const normalized = priceText.trim();
  const isPerSqFt = /\b(?:sq\.?\s*ft|sqft|square\s*f(?:ee|oo)?t)\b|\/\s*sq/i.test(normalized);

  // Extract first numeric price value (supports commas like 20,000 or decimals like 3000.50)
  const amountMatch = normalized.match(/(\d[\d,]*(?:\.\d+)?)/);
  if (!amountMatch) {
    return null;
  }

  const unitPriceInr = Number(amountMatch[1].replace(/,/g, ""));
  if (!Number.isFinite(unitPriceInr) || unitPriceInr <= 0) {
    return null;
  }

  const isGstIncluded = /\b(?:including|inclusive|incl\.?)\s*(?:of\s*)?gst\b/i.test(normalized);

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
    gstRatePercent,
    isGstIncluded,
  };
}

export function calculateConsultationQuote(params: {
  priceText: string;
  areaSqFt?: number | null;
  inrToUsdRate: number;
}): ConsultationQuote {
  const { priceText, areaSqFt, inrToUsdRate } = params;
  const parsed = parseConsultationPrice(priceText);

  if (!parsed) {
    return {
      isValid: false,
      error: "Unable to determine consultation price. Please contact support.",
      isPerSqFt: false,
      isGstIncluded: false,
      unitPriceInr: 0,
      baseInr: 0,
      gstRatePercent: 0,
      gstInr: 0,
      totalInr: 0,
      exchangeRate: inrToUsdRate,
      amountUsd: 0,
      currency: "USD",
    };
  }

  let validatedArea: number | undefined;
  let listedAmountInr = parsed.unitPriceInr;

  if (parsed.isPerSqFt) {
    const numericArea = typeof areaSqFt === "number" ? areaSqFt : Number(areaSqFt);
    if (!Number.isFinite(numericArea) || numericArea < 1) {
      return {
        isValid: false,
        error: "Please enter a valid property area in sq. ft. (minimum 1 sq. ft.).",
        isPerSqFt: true,
        isGstIncluded: parsed.isGstIncluded,
        unitPriceInr: parsed.unitPriceInr,
        baseInr: 0,
        gstRatePercent: parsed.gstRatePercent,
        gstInr: 0,
        totalInr: 0,
        exchangeRate: inrToUsdRate,
        amountUsd: 0,
        currency: "USD",
      };
    }
    if (numericArea > 1_000_000) {
      return {
        isValid: false,
        error: "Property area cannot exceed 1,000,000 sq. ft. For larger sites, please contact us directly.",
        isPerSqFt: true,
        isGstIncluded: parsed.isGstIncluded,
        unitPriceInr: parsed.unitPriceInr,
        baseInr: 0,
        gstRatePercent: parsed.gstRatePercent,
        gstInr: 0,
        totalInr: 0,
        exchangeRate: inrToUsdRate,
        amountUsd: 0,
        currency: "USD",
      };
    }
    validatedArea = Math.round(numericArea);
    listedAmountInr = roundCurrency(parsed.unitPriceInr * validatedArea);
  } else {
    listedAmountInr = roundCurrency(parsed.unitPriceInr);
  }

  let baseInr: number;
  let gstInr: number;
  let totalInr: number;

  if (parsed.isGstIncluded) {
    totalInr = listedAmountInr;
    if (parsed.gstRatePercent > 0) {
      baseInr = roundCurrency(totalInr / (1 + parsed.gstRatePercent / 100));
      gstInr = roundCurrency(totalInr - baseInr);
    } else {
      baseInr = totalInr;
      gstInr = 0;
    }
  } else {
    baseInr = listedAmountInr;
    gstInr = roundCurrency(baseInr * (parsed.gstRatePercent / 100));
    totalInr = roundCurrency(baseInr + gstInr);
  }

  if (!Number.isFinite(inrToUsdRate) || inrToUsdRate <= 0) {
    return {
      isValid: false,
      error: "Invalid exchange rate configuration.",
      isPerSqFt: parsed.isPerSqFt,
      isGstIncluded: parsed.isGstIncluded,
      unitPriceInr: parsed.unitPriceInr,
      areaSqFt: validatedArea,
      baseInr,
      gstRatePercent: parsed.gstRatePercent,
      gstInr,
      totalInr,
      exchangeRate: 0,
      amountUsd: 0,
      currency: "USD",
    };
  }

  const amountUsd = Math.max(0.01, roundCurrency(totalInr * inrToUsdRate));

  return {
    isValid: true,
    isPerSqFt: parsed.isPerSqFt,
    isGstIncluded: parsed.isGstIncluded,
    unitPriceInr: parsed.unitPriceInr,
    areaSqFt: validatedArea,
    baseInr,
    gstRatePercent: parsed.gstRatePercent,
    gstInr,
    totalInr,
    exchangeRate: Number(inrToUsdRate.toFixed(6)),
    amountUsd,
    currency: "USD",
  };
}

