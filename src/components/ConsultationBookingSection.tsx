import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  RefreshCw,
  CreditCard,
  Ruler,
} from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/authContext";
import { supabase } from "@/lib/supabase";
import {
  calculateConsultationQuote,
  parseConsultationPrice,
} from "@/lib/consultationPricing";
import { loadPayPalSdk } from "@/lib/paypal-client";

export interface ConsultationService {
  id: string;
  name: string;
  description: string;
  price: string;
  category?: string;
  custom_id?: string;
  position?: number;
}

interface PayPalConfigResponse {
  configured: boolean;
  configError?: string | null;
  clientId: string;
  env: "sandbox" | "live";
  currency: "USD";
  fx: {
    rate: number;
    source: "env" | "live" | "fallback";
    approxInrPerUsd: number;
  };
}

type PaymentUiState =
  | "idle"
  | "creating_order"
  | "capturing"
  | "success"
  | "pending_verification"
  | "cancelled"
  | "failed";

interface ReceiptDetails {
  appointmentId: string;
  serviceName: string;
  date: string;
  time: string;
  totalInr: number;
  amountUsd: number;
  orderId: string;
  captureId?: string | null;
  payerEmail?: string | null;
  name: string;
  email: string;
  phone: string;
  birthDetails: string;
  birthPlace: string;
  areaSqFt?: number;
  message?: string;
}

interface ConsultationBookingSectionProps {
  preselectedServiceQuery?: string | null;
  headingVariant?: "h1" | "h2";
}

function formatLocalDateYYYYMMDD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getInitialBookingDate(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (today.getDay() === 0) {
    today.setDate(today.getDate() + 1);
  }
  return today;
}

const TIME_SLOTS = [
  { label: "09:00 AM - 10:00 AM", short: "9:00 - 10:00 AM", period: "Morning Slot 1" },
  { label: "10:00 AM - 11:00 AM", short: "10:00 - 11:00 AM", period: "Morning Slot 2" },
  { label: "11:00 AM - 12:00 PM", short: "11:00 AM - 12:00 PM", period: "Midday Slot 1" },
  { label: "12:00 PM - 01:00 PM", short: "12:00 - 1:00 PM", period: "Midday Slot 2" },
];

const VAASTU_AREA_PRESETS = [1000, 1500, 2500];
const ADMIN_WHATSAPP_NUMBER = "918527530910";

export function ConsultationBookingSection({
  preselectedServiceQuery,
}: ConsultationBookingSectionProps) {
  const { toast } = useToast();
  const { user } = useAuth();

  // Services & PayPal Config
  const [services, setServices] = useState<ConsultationService[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(true);
  const [paypalConfig, setPaypalConfig] = useState<PayPalConfigResponse | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  // Selected service state
  const [lockedServiceId, setLockedServiceId] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [propertyAreaInput, setPropertyAreaInput] = useState<string>("1000");

  // Controlled Form Fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDetails, setBirthDetails] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [bookingDate, setBookingDate] = useState<Date | undefined>(() => getInitialBookingDate());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Payment State
  const [paymentState, setPaymentState] = useState<PaymentUiState>("idle");
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const lastOrderIdRef = useRef<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDetails | null>(null);

  // PayPal SDK Render State
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [sdkReloadCount, setSdkReloadCount] = useState(0);
  const paypalContainerRef = useRef<HTMLDivElement | null>(null);
  const buttonsInstanceRef = useRef<{ close?: () => Promise<void> } | null>(null);

  // Pre-fill email if logged in
  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  // Load consultation services
  useEffect(() => {
    let active = true;
    const fetchServices = async () => {
      try {
        const { data, error } = await supabase
          .from("consultations")
          .select("*")
          .order("position", { ascending: true });

        if (!active) return;

        if (!error && data) {
          setServices(data as ConsultationService[]);
          if (preselectedServiceQuery) {
            const q = preselectedServiceQuery.toLowerCase();
            const found = (data as ConsultationService[]).find(
              (s) => s.id === preselectedServiceQuery || s.custom_id?.toLowerCase() === q
            );
            if (found) {
              setLockedServiceId(found.id);
              setSelectedServiceId(found.id);
            } else {
              setLockedServiceId(null);
            }
          } else {
            setLockedServiceId(null);
          }
        } else {
          setServices([]);
        }
      } catch (err) {
        console.error("Error fetching consultations:", err);
      } finally {
        if (active) setIsLoadingServices(false);
      }
    };

    fetchServices();
    return () => {
      active = false;
    };
  }, [preselectedServiceQuery]);

  // Load PayPal configuration & FX rate
  const fetchPayPalConfig = useCallback(async () => {
    setIsLoadingConfig(true);
    try {
      const res = await fetch("/api/paypal/config");
      if (!res.ok) throw new Error("Failed to load payment configuration");
      const data: PayPalConfigResponse = await res.json();
      setPaypalConfig(data);
    } catch (err) {
      console.error("Error loading PayPal config:", err);
      setPaypalConfig({
        configured: false,
        clientId: "",
        env: "sandbox",
        currency: "USD",
        fx: { rate: 1 / 86, source: "fallback", approxInrPerUsd: 86 },
      });
    } finally {
      setIsLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    fetchPayPalConfig();
  }, [fetchPayPalConfig]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) || null,
    [services, selectedServiceId]
  );

  const parsedPrice = useMemo(
    () => (selectedService ? parseConsultationPrice(selectedService.price) : null),
    [selectedService]
  );

  const quote = useMemo(() => {
    if (!selectedService) return null;
    const rate = paypalConfig?.fx?.rate || 1 / 86;
    const areaNum = parsedPrice?.isPerSqFt ? Number(propertyAreaInput) : undefined;
    return calculateConsultationQuote({
      priceText: selectedService.price,
      areaSqFt: areaNum,
      inrToUsdRate: rate,
    });
  }, [selectedService, parsedPrice?.isPerSqFt, propertyAreaInput, paypalConfig?.fx?.rate]);

  const validateForm = useCallback((): boolean => {
    const errors: Record<string, string> = {};

    if (!name.trim() || name.trim().length < 2) {
      errors.name = "Please enter your full name (at least 2 characters).";
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Please enter a valid email address for your receipt.";
    }
    const digitsOnly = phone.replace(/[^\d]/g, "");
    if (!phone.trim() || digitsOnly.length < 7 || digitsOnly.length > 15) {
      errors.phone = "Please enter a valid phone number (7-15 digits).";
    }
    if (!birthDetails.trim() || birthDetails.trim().length < 2) {
      errors.birthDetails = "Please enter your date & time of birth.";
    }
    if (!birthPlace.trim() || birthPlace.trim().length < 2) {
      errors.birthPlace = "Please enter your place of birth.";
    }
    if (!selectedService) {
      errors.service = "Please select a consultation service.";
    }
    if (selectedService && parsedPrice?.isPerSqFt) {
      const area = Number(propertyAreaInput);
      if (!Number.isFinite(area) || area < 1 || area > 1_000_000) {
        errors.propertyArea = "Enter a valid property area between 1 and 1,000,000 sq. ft.";
      }
    }
    if (!bookingDate) {
      errors.date = "Please choose a preferred consultation date.";
    } else {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const chosen = new Date(bookingDate);
      chosen.setHours(0, 0, 0, 0);
      if (chosen < todayStart) {
        errors.date = "Selected date cannot be in the past.";
      }
    }
    if (!selectedTime) {
      errors.time = "Please select a preferred time slot.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      const firstError = Object.values(errors)[0];
      toast({
        title: "Please Complete Booking Details",
        description: firstError,
        variant: "destructive",
      });
      return false;
    }

    return true;
  }, [
    name,
    email,
    phone,
    birthDetails,
    birthPlace,
    selectedService,
    parsedPrice?.isPerSqFt,
    propertyAreaInput,
    bookingDate,
    selectedTime,
    toast,
  ]);

  // Ref keeps latest state accessible inside PayPal callbacks without remounting buttons
  const latestRef = useRef({
    name,
    email,
    phone,
    birthDetails,
    birthPlace,
    bookingDate,
    selectedTime,
    message,
    selectedService,
    parsedPrice,
    propertyAreaInput,
    quote,
    appointmentId,
    validateForm,
  });

  useEffect(() => {
    latestRef.current = {
      name,
      email,
      phone,
      birthDetails,
      birthPlace,
      bookingDate,
      selectedTime,
      message,
      selectedService,
      parsedPrice,
      propertyAreaInput,
      quote,
      appointmentId,
      validateForm,
    };
  });

  // Load PayPal SDK when configured
  useEffect(() => {
    if (isLoadingConfig || !paypalConfig?.configured || !paypalConfig.clientId) {
      return;
    }

    let cancelled = false;
    setSdkError(null);
    setSdkReady(false);

    loadPayPalSdk(paypalConfig.clientId, paypalConfig.currency)
      .then(() => {
        if (!cancelled) setSdkReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setSdkError(err.message || "Failed to load PayPal SDK.");
          setSdkReady(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLoadingConfig, paypalConfig?.configured, paypalConfig?.clientId, paypalConfig?.currency, sdkReloadCount]);

  const isReceiptView = paymentState === "success" || paymentState === "pending_verification";

  // Render PayPal Buttons once SDK is ready and not on receipt screen.
  // IMPORTANT: Do not include transient paymentState or lastOrderId in deps,
  // otherwise updating state during createOrder/onApprove would unmount the open PayPal popup.
  useEffect(() => {
    if (!sdkReady || !window.paypal || !paypalContainerRef.current || isReceiptView) return;

    const container = paypalContainerRef.current;
    container.innerHTML = "";

    const instance = window.paypal.Buttons({
      style: {
        layout: "vertical",
        color: "gold",
        shape: "rect",
        label: "paypal",
        height: 46,
      },
      onClick: (_data, actions) => {
        const isValid = latestRef.current.validateForm();
        if (!isValid) {
          return actions.reject();
        }
        return actions.resolve();
      },
      createOrder: async () => {
        const cur = latestRef.current;
        if (!cur.selectedService || !cur.bookingDate || !cur.selectedTime) {
          throw new Error("Please select a consultation service, date, and time slot.");
        }

        setPaymentState("creating_order");
        setPaymentMessage(null);

        const formattedDate = formatLocalDateYYYYMMDD(cur.bookingDate);
        const areaSqFt = cur.parsedPrice?.isPerSqFt ? Number(cur.propertyAreaInput) : null;
        const attemptKey =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        const response = await fetch("/api/paypal/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cur.name.trim(),
            email: cur.email.trim(),
            phone: cur.phone.trim(),
            birthDetails: cur.birthDetails.trim(),
            birthPlace: cur.birthPlace.trim(),
            date: formattedDate,
            time: cur.selectedTime,
            serviceId: cur.selectedService.id,
            consultationType: cur.selectedService.name,
            propertyAreaSqFt: areaSqFt,
            message: cur.message.trim() || null,
            existingAppointmentId: cur.appointmentId,
            idempotencyKey: attemptKey,
          }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.orderId) {
          if (data.appointmentId) {
            setAppointmentId(data.appointmentId);
          }
          const errMsg = data.error || "Unable to create PayPal order. Please try again.";
          setPaymentState("failed");
          setPaymentMessage(errMsg);
          toast({
            title: "Checkout Error",
            description: errMsg,
            variant: "destructive",
          });
          throw new Error(errMsg);
        }

        setAppointmentId(data.appointmentId);
        lastOrderIdRef.current = data.orderId;
        setPaymentState("idle");
        return data.orderId;
      },
      onApprove: async (data, actions) => {
        const cur = latestRef.current;
        setPaymentState("capturing");
        setPaymentMessage("Verifying and capturing your payment with PayPal...");

        try {
          const response = await fetch("/api/paypal/capture-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: data.orderID,
              appointmentId: cur.appointmentId,
            }),
          });

          const resData = await response.json().catch(() => ({}));

          // Recoverable PayPal funding failure -> prompt buyer to pick another card inside PayPal
          if (resData.recoverable && resData.code === "INSTRUMENT_DECLINED") {
            setPaymentState("failed");
            setPaymentMessage(resData.error);
            toast({
              title: "Card or Funding Method Declined",
              description: "Please choose a different payment method in PayPal.",
              variant: "destructive",
            });
            return actions.restart();
          }

          if (response.status === 202 || resData.pending) {
            setPaymentState("pending_verification");
            setPaymentMessage(
              resData.error ||
              "Your payment is pending review by PayPal. Your consultation will be confirmed automatically once cleared."
            );
            setReceipt({
              appointmentId: resData.appointment?.id || cur.appointmentId || "",
              serviceName: cur.selectedService?.name || "",
              date: cur.bookingDate ? cur.bookingDate.toLocaleDateString("en-IN") : "",
              time: cur.selectedTime || "",
              totalInr: cur.quote?.totalInr || 0,
              amountUsd: cur.quote?.amountUsd || 0,
              orderId: data.orderID,
              captureId: resData.captureId,
              name: cur.name,
              email: cur.email,
              phone: cur.phone,
              birthDetails: cur.birthDetails,
              birthPlace: cur.birthPlace,
              areaSqFt: cur.parsedPrice?.isPerSqFt ? Number(cur.propertyAreaInput) : undefined,
              message: cur.message,
            });
            return;
          }

          if (!response.ok || !resData.success) {
            const errMsg = resData.error || "Payment verification failed. No funds were captured.";
            setPaymentState("failed");
            setPaymentMessage(errMsg);
            toast({
              title: "Payment Failed",
              description: errMsg,
              variant: "destructive",
            });
            return;
          }

          setPaymentState("success");
          setPaymentMessage(null);
          setReceipt({
            appointmentId: resData.appointment?.id || cur.appointmentId || "",
            serviceName: cur.selectedService?.name || "",
            date: cur.bookingDate ? cur.bookingDate.toLocaleDateString("en-IN") : "",
            time: cur.selectedTime || "",
            totalInr: cur.quote?.totalInr || 0,
            amountUsd: cur.quote?.amountUsd || 0,
            orderId: data.orderID,
            captureId: resData.captureId,
            payerEmail: resData.payerEmail,
            name: cur.name,
            email: cur.email,
            phone: cur.phone,
            birthDetails: cur.birthDetails,
            birthPlace: cur.birthPlace,
            areaSqFt: cur.parsedPrice?.isPerSqFt ? Number(cur.propertyAreaInput) : undefined,
            message: cur.message,
          });

          toast({
            title: "Payment Confirmed!",
            description: "Your consultation booking and PayPal payment are complete.",
          });
        } catch (err: any) {
          const errMsg = err?.message || "Network error while capturing payment. Please check your booking or retry.";
          setPaymentState("failed");
          setPaymentMessage(errMsg);
          toast({
            title: "Capture Failed",
            description: errMsg,
            variant: "destructive",
          });
        }
      },
      onCancel: async (data) => {
        const cur = latestRef.current;
        const cancelMsg = "PayPal checkout was cancelled. No charge was made — you can retry whenever ready.";
        setPaymentState("cancelled");
        setPaymentMessage(cancelMsg);

        if (cur.appointmentId) {
          await fetch("/api/paypal/fail-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              appointmentId: cur.appointmentId,
              orderId: data?.orderID || lastOrderIdRef.current,
              status: "cancelled",
              reason: "Payment cancelled by customer in PayPal popup",
            }),
          }).catch(() => null);
        }

        toast({
          title: "Payment Cancelled",
          description: "Your booking details are saved. Click PayPal to try again.",
        });
      },
      onError: async (err) => {
        console.error("PayPal SDK error:", err);
        const cur = latestRef.current;
        const errMsg =
          err?.message && !String(err.message).includes("Window closed")
            ? String(err.message)
            : "PayPal encountered an error processing your payment. Please try again.";

        setPaymentState("failed");
        setPaymentMessage(errMsg);

        if (cur.appointmentId) {
          await fetch("/api/paypal/fail-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              appointmentId: cur.appointmentId,
              orderId: lastOrderIdRef.current,
              status: "failed",
              reason: errMsg.slice(0, 450),
            }),
          }).catch(() => null);
        }
      },
    });

    buttonsInstanceRef.current = instance;
    instance.render(container).catch((err) => {
      console.error("Failed to render PayPal buttons:", err);
    });

    return () => {
      if (buttonsInstanceRef.current?.close) {
        buttonsInstanceRef.current.close().catch(() => null);
      }
      container.innerHTML = "";
    };
  }, [sdkReady, isReceiptView, toast]);

  const openWhatsAppSupportOrReceipt = (mode: "receipt" | "help" | "book") => {
    if (mode === "book") {
      if (!validateForm() || !selectedService || !bookingDate || !selectedTime) {
        return;
      }
      const areaLine =
        parsedPrice?.isPerSqFt && propertyAreaInput
          ? `%0A*Property Area:* ${propertyAreaInput} sq. ft.`
          : "";
      const feeLine = quote?.isValid
        ? `%0A*Consultation Fee:* ₹${quote.totalInr.toLocaleString("en-IN")} (incl. GST)`
        : `%0A*Consultation Fee:* ${selectedService.price}`;
      const text = `Hello Acharya Om Shah,%0A%0AI would like to book a *${selectedService.name}* consultation.${areaLine}${feeLine}%0A%0A*Name:* ${name.trim()}%0A*Email:* ${email.trim()}%0A*Phone:* ${phone.trim()}%0A*Birth Details:* ${birthDetails.trim()}%0A*Birth Place:* ${birthPlace.trim()}%0A*Preferred Date:* ${formatLocalDateYYYYMMDD(bookingDate)}%0A*Preferred Time:* ${selectedTime}%0A%0A*Additional Message:* ${message.trim() || "N/A"}`;
      window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`, "_blank");
      toast({
        title: "Opening WhatsApp",
        description: "Send the message to Acharya Om Shah to complete your booking.",
      });
      return;
    }

    if (mode === "receipt" && receipt) {
      const areaLine = receipt.areaSqFt ? `%0A*Property Area:* ${receipt.areaSqFt} sq. ft.` : "";
      const text = `Hello Acharya Om Shah,%0A%0AI have completed my consultation payment via PayPal.%0A%0A*Booking ID:* ${receipt.appointmentId}%0A*Service:* ${receipt.serviceName}${areaLine}%0A*Paid Amount:* ₹${receipt.totalInr.toLocaleString("en-IN")} ($${receipt.amountUsd.toFixed(2)} USD)%0A*PayPal Order ID:* ${receipt.orderId}%0A*PayPal Capture ID:* ${receipt.captureId || "Pending"}%0A*Name:* ${receipt.name}%0A*Email:* ${receipt.email}%0A*Phone:* ${receipt.phone}%0A*Birth Details:* ${receipt.birthDetails}%0A*Birth Place:* ${receipt.birthPlace}%0A*Preferred Date:* ${receipt.date}%0A*Preferred Time:* ${receipt.time}%0A*Message:* ${receipt.message || "N/A"}`;
      window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`, "_blank");
      return;
    }

    const serviceText = selectedService?.name || "Consultation";
    const text = `Hello Acharya Om Shah,%0A%0AI need assistance completing payment for *${serviceText}*.%0A*Name:* ${name || "N/A"}%0A*Email:* ${email || "N/A"}%0A*Phone:* ${phone || "N/A"}%0A*Booking Ref:* ${appointmentId || "Not created yet"}%0A*Issue:* ${paymentMessage || "PayPal checkout assistance"}`;
    window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`, "_blank");
  };

  const resetForNewBooking = () => {
    setPaymentState("idle");
    setPaymentMessage(null);
    setAppointmentId(null);
    lastOrderIdRef.current = null;
    setReceipt(null);
  };

  const clearError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const visibleServices = lockedServiceId
    ? services.filter((s) => s.id === lockedServiceId)
    : services;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
      {/* Left Column: Astrologer Bio & Live Fee Breakdown */}
      <div className="lg:col-span-1">
        <Card className="h-full">
          <CardContent className="p-6 text-center space-y-4">
            <div className="relative mb-2">
              <Avatar className="w-40 h-40 mx-auto border-4 border-accent/20 shadow-md overflow-hidden">
                <AvatarImage
                  src="/aacharya-om-shah.png"
                  alt="Acharya Om Shah"
                  className="object-cover object-[center_22%] scale-110"
                />
                <AvatarFallback>AOS</AvatarFallback>
              </Avatar>
            </div>
            <div>
              <h3 className="font-serif text-2xl font-bold">Acharya Om Shah</h3>
              <p className="text-accent font-medium text-sm">Astrologer</p>
              <p className="text-muted-foreground text-xs italic">(Karmic Consultant)</p>
            </div>

            <div className="space-y-3 text-[11px] text-muted-foreground border-t pt-4 text-left">
              <p className="flex items-start gap-3">
                <Badge variant="outline" className="w-[60px] h-4 px-0 justify-center text-[9px] uppercase flex-shrink-0">
                  Acharya
                </Badge>
                <span className="flex-1">Jyotish, BVB-Delhi (Gold Medal)</span>
              </p>
              <p className="flex items-start gap-3">
                <Badge variant="outline" className="w-[60px] h-4 px-0 justify-center text-[9px] uppercase flex-shrink-0">
                  Diploma
                </Badge>
                <span className="flex-1">Medical Astrology, Vaastu Shastra & Palmistry</span>
              </p>
              <p className="flex items-start gap-3">
                <Badge variant="outline" className="w-[60px] h-4 px-0 justify-center text-[9px] uppercase flex-shrink-0">
                  Academic
                </Badge>
                <span className="flex-1">
                  PhD (Astrology) Research Scholar <br />
                  M.A.(Astrology) <br />
                  Pre-PhD (Molecular Medicine) <br />
                  M.Sc.(Medical Microbiology)
                </span>
              </p>
            </div>

            <div className="pt-4 border-t text-left space-y-3">
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider">Consultation Fee</p>
                <div className="font-bold text-accent text-xl">
                  {selectedService ? selectedService.price : "Select Service"}
                </div>
              </div>

              {selectedService && quote?.isValid && (
                <div className="rounded-xl bg-muted/50 border p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {quote.isPerSqFt && quote.areaSqFt
                        ? `Service (${quote.areaSqFt.toLocaleString("en-IN")} sq.ft)`
                        : "Base Fee"}
                    </span>
                    <span className="font-medium">₹{quote.baseInr.toLocaleString("en-IN")}</span>
                  </div>
                  {quote.gstRatePercent > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        GST ({quote.gstRatePercent}%{quote.isGstIncluded ? " incl." : ""})
                      </span>
                      <span className="font-medium">₹{quote.gstInr.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  <div className="border-t pt-2 flex justify-between font-semibold text-sm">
                    <span>Total (INR)</span>
                    <span>₹{quote.totalInr.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between items-center text-accent font-bold text-sm pt-1">
                    <span>PayPal Checkout</span>
                    <span>${quote.amountUsd.toFixed(2)} USD</span>
                  </div>
                  {paypalConfig?.fx && (
                    <p className="text-[10px] text-muted-foreground leading-snug pt-1">
                      Converted at 1 USD ≈ ₹{paypalConfig.fx.approxInrPerUsd} ({paypalConfig.env === "sandbox" ? "Sandbox Mode" : "Live Rate"}).
                    </p>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right Column: Booking Form + PayPal Checkout / Receipt */}
      <div className="lg:col-span-2">
        <Card>
          <CardContent className="p-6 sm:p-8">
            {paymentState === "success" && receipt ? (
              <div className="space-y-6 py-4" data-testid="payment-success-receipt">
                <div className="text-center space-y-3">
                  <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h3 className="font-serif text-3xl font-bold text-foreground">
                    Consultation Confirmed
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Thank you, <span className="font-semibold text-foreground">{receipt.name}</span>. Your payment has been verified and your booking is saved.
                  </p>
                </div>

                <div className="rounded-xl border bg-muted/30 p-5 space-y-3 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Booking Reference</p>
                      <p className="font-mono text-xs font-semibold break-all">{receipt.appointmentId}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Service</p>
                      <p className="font-semibold">{receipt.serviceName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Date & Time</p>
                      <p className="font-semibold">{receipt.date} · {receipt.time}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Amount Paid</p>
                      <p className="font-bold text-accent">
                        ${receipt.amountUsd.toFixed(2)} USD{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          (₹{receipt.totalInr.toLocaleString("en-IN")})
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">PayPal Order ID</p>
                      <p className="font-mono text-xs">{receipt.orderId}</p>
                    </div>
                    {receipt.captureId && (
                      <div>
                        <p className="text-xs text-muted-foreground">PayPal Capture ID</p>
                        <p className="font-mono text-xs">{receipt.captureId}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    type="button"
                    size="lg"
                    className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => openWhatsAppSupportOrReceipt("receipt")}
                  >
                    <SiWhatsapp className="w-4 h-4 mr-2" />
                    Send Receipt on WhatsApp
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    className="flex-1"
                    onClick={resetForNewBooking}
                  >
                    Book Another Consultation
                  </Button>
                </div>
              </div>
            ) : paymentState === "pending_verification" && receipt ? (
              <div className="space-y-6 py-4">
                <Alert className="border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/20">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <AlertTitle>Payment Pending Verification</AlertTitle>
                  <AlertDescription className="mt-1 space-y-2">
                    <p>{paymentMessage}</p>
                    <p className="text-xs font-mono">
                      Booking ID: {receipt.appointmentId} | PayPal Order: {receipt.orderId}
                    </p>
                  </AlertDescription>
                </Alert>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    type="button"
                    className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => openWhatsAppSupportOrReceipt("receipt")}
                  >
                    <SiWhatsapp className="w-4 h-4 mr-2" />
                    Notify via WhatsApp
                  </Button>
                  <Button type="button" variant="outline" className="flex-1" onClick={resetForNewBooking}>
                    Start New Booking
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-6 relative">
                {(paymentState === "creating_order" || paymentState === "capturing") && (
                  <div className="absolute inset-0 z-20 bg-background/80 backdrop-blur-sm rounded-lg flex flex-col items-center justify-center p-6 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-accent mb-3" />
                    <p className="font-semibold text-base">
                      {paymentState === "capturing"
                        ? "Confirming Payment with PayPal..."
                        : "Preparing Secure PayPal Checkout..."}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Please do not refresh or close this tab.
                    </p>
                  </div>
                )}

                {/* Customer Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="consultation-name">Full Name *</Label>
                    <Input
                      id="consultation-name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearError("name");
                      }}
                      placeholder="Your Full Name"
                      className={fieldErrors.name ? "border-destructive" : ""}
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-destructive">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="consultation-email">Email Address *</Label>
                    <Input
                      id="consultation-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearError("email");
                      }}
                      placeholder="you@example.com"
                      className={fieldErrors.email ? "border-destructive" : ""}
                    />
                    {fieldErrors.email && (
                      <p className="text-xs text-destructive">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="consultation-phone">Phone / WhatsApp Number *</Label>
                    <Input
                      id="consultation-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        clearError("phone");
                      }}
                      placeholder="+91 98765 43210"
                      className={fieldErrors.phone ? "border-destructive" : ""}
                    />
                    {fieldErrors.phone && (
                      <p className="text-xs text-destructive">{fieldErrors.phone}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="consultation-birth-details">Date & Time of Birth *</Label>
                    <Input
                      id="consultation-birth-details"
                      value={birthDetails}
                      onChange={(e) => {
                        setBirthDetails(e.target.value);
                        clearError("birthDetails");
                      }}
                      placeholder="15 Aug 1990, 10:30 AM"
                      className={fieldErrors.birthDetails ? "border-destructive" : ""}
                    />
                    {fieldErrors.birthDetails && (
                      <p className="text-xs text-destructive">{fieldErrors.birthDetails}</p>
                    )}
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="consultation-birth-place">Place of Birth *</Label>
                    <Input
                      id="consultation-birth-place"
                      value={birthPlace}
                      onChange={(e) => {
                        setBirthPlace(e.target.value);
                        clearError("birthPlace");
                      }}
                      placeholder="City, State, Country"
                      className={fieldErrors.birthPlace ? "border-destructive" : ""}
                    />
                    {fieldErrors.birthPlace && (
                      <p className="text-xs text-destructive">{fieldErrors.birthPlace}</p>
                    )}
                  </div>
                </div>

                {/* Service Selection */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>{lockedServiceId ? "Selected Service *" : "Select Service *"}</Label>
                    {lockedServiceId && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="p-0 h-auto text-xs underline hover:bg-transparent text-accent"
                        onClick={() => setLockedServiceId(null)}
                      >
                        Change Service
                      </Button>
                    )}
                  </div>

                  {isLoadingServices ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />
                      ))}
                    </div>
                  ) : visibleServices.length === 0 ? (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        No consultation services are currently listed. Please try again later.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {visibleServices.map((service) => {
                        const isSelected = selectedServiceId === service.id;
                        return (
                          <div
                            key={service.id}
                            onClick={() => {
                              setSelectedServiceId(service.id);
                              clearError("service");
                              if (paymentState === "failed" || paymentState === "cancelled") {
                                setPaymentState("idle");
                                setPaymentMessage(null);
                              }
                            }}
                            className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${isSelected
                              ? "border-accent bg-accent/5"
                              : "border-border hover:border-accent/40"
                              }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1 sm:gap-4 mb-1.5">
                              <h4 className="font-bold leading-snug">{service.name}</h4>
                              <span className="text-accent font-bold text-sm sm:text-right sm:shrink-0">
                                {service.price}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">{service.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {fieldErrors.service && (
                    <p className="text-xs text-destructive">{fieldErrors.service}</p>
                  )}
                </div>

                {/* Vaastu Property Area Calculator */}
                {selectedService && parsedPrice?.isPerSqFt && (
                  <div className="rounded-xl border-2 border-accent/30 bg-accent/5 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="property-area" className="flex items-center gap-2 font-semibold">
                        <Ruler className="w-4 h-4 text-accent" />
                        Property Area (sq. ft.) *
                      </Label>
                      <span className="text-xs text-muted-foreground">
                        ₹{parsedPrice.unitPriceInr}/sq.ft ({parsedPrice.isGstIncluded ? "incl. GST" : `+ ${parsedPrice.gstRatePercent}% GST`})
                      </span>
                    </div>
                    <Input
                      id="property-area"
                      type="number"
                      min={1}
                      max={1000000}
                      step={1}
                      value={propertyAreaInput}
                      onChange={(e) => {
                        setPropertyAreaInput(e.target.value);
                        clearError("propertyArea");
                      }}
                      placeholder="Enter area in sq. ft. (e.g. 1200)"
                      className={fieldErrors.propertyArea ? "border-destructive bg-background" : "bg-background"}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">Quick select:</span>
                      {VAASTU_AREA_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          size="sm"
                          variant={Number(propertyAreaInput) === preset ? "default" : "outline"}
                          className="h-7 text-xs"
                          onClick={() => {
                            setPropertyAreaInput(String(preset));
                            clearError("propertyArea");
                          }}
                        >
                          {preset.toLocaleString("en-IN")} sq.ft
                        </Button>
                      ))}
                    </div>
                    {fieldErrors.propertyArea && (
                      <p className="text-xs text-destructive">{fieldErrors.propertyArea}</p>
                    )}
                    {quote && !quote.isValid && quote.error && !fieldErrors.propertyArea && (
                      <p className="text-xs text-destructive">{quote.error}</p>
                    )}
                  </div>
                )}

                {/* Date & Time Slot */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Select Date *</Label>
                    <div className="border rounded-md p-2 flex justify-center bg-background">
                      <Calendar
                        mode="single"
                        selected={bookingDate}
                        onSelect={(d) => {
                          setBookingDate(d);
                          clearError("date");
                        }}
                        disabled={(d) => {
                          const todayStart = new Date();
                          todayStart.setHours(0, 0, 0, 0);
                          return d < todayStart || d.getDay() === 0;
                        }}
                      />
                    </div>
                    {fieldErrors.date && (
                      <p className="text-xs text-destructive">{fieldErrors.date}</p>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-semibold">Select Time Slot *</Label>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-accent" /> 60 mins / slot
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {TIME_SLOTS.map((slot) => {
                        const isSelected = selectedTime === slot.label;
                        return (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => {
                              setSelectedTime(slot.label);
                              clearError("time");
                            }}
                            className={`relative text-left p-3 rounded-xl border transition-all duration-200 flex items-center justify-between group ${isSelected
                              ? "bg-accent/10 border-accent shadow-sm ring-2 ring-accent/30"
                              : "bg-background/80 hover:bg-muted/50 border-border/70 hover:border-accent/40"
                              }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full ${isSelected
                                    ? "bg-accent text-accent-foreground"
                                    : "bg-muted text-muted-foreground"
                                    }`}
                                >
                                  {slot.period}
                                </span>
                              </div>
                              <p
                                className={`text-xs font-semibold ${isSelected
                                  ? "text-accent"
                                  : "text-foreground group-hover:text-accent"
                                  } transition-colors`}
                              >
                                {slot.label}
                              </p>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${isSelected
                                ? "bg-accent border-accent text-white"
                                : "border-muted-foreground/30 group-hover:border-accent/50"
                                }`}
                            >
                              {isSelected ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <span className="w-1.5 h-1.5 rounded-full bg-transparent group-hover:bg-accent/40" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {fieldErrors.time && (
                      <p className="text-xs text-destructive">{fieldErrors.time}</p>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="consultation-message">Additional Message</Label>
                      <Textarea
                        id="consultation-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Optional questions or specific concerns..."
                        rows={3}
                      />
                    </div>
                  </div>
                </div>

                {/* Failure / Cancelled Banners */}
                {paymentState === "failed" && paymentMessage && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Payment Failed</AlertTitle>
                    <AlertDescription className="space-y-2 mt-1">
                      <p>{paymentMessage}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-background text-foreground"
                          onClick={() => {
                            setPaymentState("idle");
                            setPaymentMessage(null);
                          }}
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Dismiss & Retry
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white"
                          onClick={() => openWhatsAppSupportOrReceipt("help")}
                        >
                          <SiWhatsapp className="w-3.5 h-3.5 mr-1.5" />
                          Get Help on WhatsApp
                        </Button>
                      </div>
                    </AlertDescription>
                  </Alert>
                )}

                {paymentState === "cancelled" && paymentMessage && (
                  <Alert className="border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/20">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <AlertTitle>Payment Cancelled</AlertTitle>
                    <AlertDescription>{paymentMessage}</AlertDescription>
                  </Alert>
                )}

                {/* Payment & Booking Actions */}
                <div className="rounded-xl border bg-muted/20 p-5 space-y-4">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => openWhatsAppSupportOrReceipt("book")}
                    data-testid="button-book-whatsapp"
                  >
                    <SiWhatsapp className="w-5 h-5 mr-2" />
                    Book via WhatsApp
                  </Button>

                  <div className="relative flex py-1 items-center">
                    <div className="flex-grow border-t border-border" />
                    <span className="flex-shrink mx-3 text-xs uppercase tracking-wider text-muted-foreground">
                      Or
                    </span>
                    <div className="flex-grow border-t border-border" />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-accent" />
                      <div>
                        <p className="font-semibold text-sm">Pay & Confirm Consultation via PayPal</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
                          Secure PayPal Checkout (PayPal Balance, Debit & Credit Cards)
                        </p>
                      </div>
                    </div>
                    {quote?.isValid && (
                      <div className="text-left sm:text-right">
                        <p className="text-base font-bold text-accent">
                          ${quote.amountUsd.toFixed(2)} USD
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          ₹{quote.totalInr.toLocaleString("en-IN")} incl. GST
                        </p>
                      </div>
                    )}
                  </div>

                  {isLoadingConfig ? (
                    <div className="flex items-center justify-center py-6 text-sm text-muted-foreground gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading payment gateway...
                    </div>
                  ) : !paypalConfig?.configured ? (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>PayPal Configuration Issue</AlertTitle>
                      <AlertDescription className="space-y-2 mt-1">
                        <p className="text-xs">
                          {paypalConfig?.configError || (
                            <>
                              Add <code className="font-mono">PAYPAL_CLIENT_ID</code> and{" "}
                              <code className="font-mono">PAYPAL_CLIENT_SECRET</code> (and{" "}
                              <code className="font-mono">PAYPAL_ENV=sandbox</code>) to your{" "}
                              <code className="font-mono">.env</code> file to enable PayPal checkout.
                            </>
                          )}
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-background text-foreground"
                          onClick={fetchPayPalConfig}
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Recheck Configuration
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : sdkError ? (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Unable to Load PayPal</AlertTitle>
                      <AlertDescription className="space-y-2 mt-1">
                        <p className="text-xs">{sdkError}</p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-background text-foreground"
                          onClick={() => setSdkReloadCount((c) => c + 1)}
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Retry Loading PayPal
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <div className="space-y-2">
                      {!sdkReady && (
                        <div className="flex items-center justify-center py-4 text-sm text-muted-foreground gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Initializing PayPal buttons...
                        </div>
                      )}
                      <div
                        ref={paypalContainerRef}
                        className="min-h-[48px]"
                        data-testid="paypal-buttons-container"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
