export interface PayPalButtonsActions {
  resolve: () => Promise<void>;
  reject: () => Promise<void>;
  restart: () => Promise<void>;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
}

export interface PayPalNamespace {
  Buttons: (options: {
    style?: {
      layout?: "vertical" | "horizontal";
      color?: "gold" | "blue" | "silver" | "white" | "black";
      shape?: "rect" | "pill";
      label?: "paypal" | "checkout" | "buynow" | "pay";
      height?: number;
      tagline?: boolean;
    };
    onInit?: (data: any, actions: PayPalButtonsActions) => void;
    onClick?: (data: any, actions: PayPalButtonsActions) => Promise<void> | void;
    createOrder: (data: any, actions: any) => Promise<string>;
    onApprove: (data: { orderID: string; payerID?: string }, actions: PayPalButtonsActions) => Promise<void>;
    onCancel?: (data: { orderID?: string }) => Promise<void> | void;
    onError?: (err: any) => void;
  }) => {
    isEligible?: () => boolean;
    render: (container: HTMLElement | string) => Promise<void>;
    close?: () => Promise<void>;
  };
}

declare global {
  interface Window {
    paypal?: PayPalNamespace;
  }
}

let activeLoadPromise: Promise<PayPalNamespace> | null = null;
let loadedClientId: string | null = null;

export function loadPayPalSdk(clientId: string, currency = "USD"): Promise<PayPalNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("PayPal SDK can only load in the browser."));
  }

  if (!clientId) {
    return Promise.reject(new Error("Missing PayPal Client ID."));
  }

  if (window.paypal && loadedClientId === clientId) {
    return Promise.resolve(window.paypal);
  }

  if (activeLoadPromise && loadedClientId === clientId) {
    return activeLoadPromise;
  }

  // Remove stale PayPal scripts if clientId changed
  const existingScripts = document.querySelectorAll('script[data-paypal-sdk="true"]');
  existingScripts.forEach((el) => el.remove());

  loadedClientId = clientId;
  activeLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const params = new URLSearchParams({
      "client-id": clientId,
      currency,
      intent: "capture",
      components: "buttons",
    });

    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    script.async = true;
    script.setAttribute("data-paypal-sdk", "true");

    script.onload = () => {
      if (window.paypal) {
        resolve(window.paypal);
      } else {
        activeLoadPromise = null;
        reject(new Error("PayPal SDK loaded but window.paypal is unavailable."));
      }
    };

    script.onerror = () => {
      activeLoadPromise = null;
      loadedClientId = null;
      reject(new Error("Failed to load PayPal Checkout script. Please check your internet connection or disable ad-blockers and retry."));
    };

    document.body.appendChild(script);
  });

  return activeLoadPromise;
}

