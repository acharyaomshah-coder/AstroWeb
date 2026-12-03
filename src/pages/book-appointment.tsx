import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { SEOHead } from "@/components/SEOHead";
import { ConsultationBookingSection } from "@/components/ConsultationBookingSection";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Calendar as CalendarIcon, Video, Check, X, Mail } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { getAdminEmailUrl, getAdminWhatsAppUrl } from "@/lib/appointmentContact";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/authContext";
import { getAuthToken } from "@/lib/supabase";

interface Appointment {
  id: string;
  name: string;
  email: string;
  phone: string;
  birthDetails?: string | null;
  birthPlace?: string | null;
  date: string;
  time: string;
  consultationType: string;
  propertyAreaSqFt?: number | null;
  message?: string;
  status: string;
  paymentStatus?: string;
  totalInr?: number | string | null;
  amountUsd?: number | string | null;
  paypalOrderId?: string | null;
  paypalCaptureId?: string | null;
  paymentFailureReason?: string | null;
  createdAt?: string;
}

export default function BookAppointment() {
  const router = useRouter();
  const { toast } = useToast();
  const { isAdmin, loading: authLoading } = useAuth();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const serviceQuery =
    typeof router.query.service === "string" ? router.query.service : null;

  const {
    data: appointments = [],
    isLoading: appointmentsLoading,
    refetch,
  } = useQuery<Appointment[]>({
    queryKey: ["/api/appointments"],
    queryFn: async () => {
      const token = await getAuthToken();
      if (!token) return [];
      const response = await fetch("/api/appointments", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return [];
      return response.json();
    },
    enabled: isAdmin && !authLoading,
  });

  const updateAppointmentStatus = async (appointmentId: string, newStatus: string) => {
    setUpdatingId(appointmentId);
    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/appointments/${appointmentId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) throw new Error("Failed to update status");

      toast({
        title: "Success",
        description: `Appointment ${newStatus} successfully`,
      });
      refetch();
    } catch {
      toast({
        title: "Error",
        description: "Failed to update appointment status",
        variant: "destructive",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const startMeeting = (appointmentId: string) => {
    const roomId = appointmentId.substring(0, 21).replace(/-/g, "").toLowerCase();
    const meetingUrl = `https://meet.google.com/${roomId}`;
    window.open(meetingUrl, "_blank");
    toast({
      title: "Google Meet Opened",
      description: `Share this link with the customer: ${meetingUrl}`,
    });
  };

  const getPaymentBadge = (paymentStatus?: string) => {
    switch (paymentStatus) {
      case "completed":
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Paid</Badge>;
      case "pending_verification":
        return <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Pending Review</Badge>;
      case "failed":
        return <Badge variant="destructive">Payment Failed</Badge>;
      case "cancelled":
        return <Badge variant="outline" className="border-amber-400 text-amber-700">Cancelled</Badge>;
      case "refunded":
        return <Badge variant="secondary">Refunded</Badge>;
      default:
        return <Badge variant="outline">Payment Pending</Badge>;
    }
  };

  if (isAdmin && !authLoading) {
    return (
      <>
        <SEOHead
          title="Consultation Bookings - Vedic Intuition Admin"
          description="Admin dashboard for managing consultation bookings."
        />
        <div className="min-h-screen bg-background">
          <div className="bg-primary text-primary-foreground py-16">
            <div className="container mx-auto px-4 lg:px-8 text-center">
              <h1 className="font-serif text-4xl md:text-5xl font-bold mb-4">
                Consultation Bookings
              </h1>
              <p className="text-primary-foreground/90 text-lg max-w-2xl mx-auto">
                Manage all customer consultation bookings and PayPal payments
              </p>
            </div>
          </div>

          <div className="container mx-auto px-4 lg:px-8 py-12">
            {appointmentsLoading ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground">Loading bookings...</p>
                </CardContent>
              </Card>
            ) : appointments.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground">No consultation bookings yet</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {Array.isArray(appointments) &&
                  appointments.map((appointment) => (
                    <Card key={appointment.id} className="hover-elevate">
                      <CardContent className="p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div>
                            <p className="text-sm text-muted-foreground">Name</p>
                            <p className="font-semibold">{appointment.name}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Email</p>
                            <p className="font-semibold text-sm">{appointment.email}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Phone</p>
                            <p className="font-semibold">{appointment.phone}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Service</p>
                            <Badge>{appointment.consultationType}</Badge>
                            {appointment.propertyAreaSqFt && (
                              <span className="text-xs text-muted-foreground ml-2">
                                ({appointment.propertyAreaSqFt} sq.ft.)
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <CalendarIcon className="w-4 h-4" />
                              Date
                            </p>
                            <p className="font-semibold">{appointment.date}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              Time
                            </p>
                            <p className="font-semibold">{appointment.time}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Booking / Payment</p>
                            <div className="flex flex-wrap gap-1.5 mt-0.5">
                              <Badge
                                variant={
                                  appointment.status === "accepted"
                                    ? "default"
                                    : appointment.status === "declined"
                                      ? "destructive"
                                      : appointment.status === "completed"
                                        ? "secondary"
                                        : "outline"
                                }
                              >
                                {appointment.status}
                              </Badge>
                              {getPaymentBadge(appointment.paymentStatus)}
                            </div>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Amount / Booked</p>
                            {appointment.amountUsd ? (
                              <p className="font-semibold text-sm text-accent">
                                ${Number(appointment.amountUsd).toFixed(2)} USD
                                {appointment.totalInr
                                  ? ` (₹${Number(appointment.totalInr).toLocaleString("en-IN")})`
                                  : ""}
                              </p>
                            ) : (
                              <p className="font-semibold text-sm">
                                {appointment.createdAt
                                  ? new Date(appointment.createdAt).toLocaleDateString()
                                  : "N/A"}
                              </p>
                            )}
                          </div>
                        </div>

                        {(appointment.birthDetails || appointment.birthPlace) && (
                          <div className="mt-4 pt-3 border-t grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-muted-foreground">
                            {appointment.birthDetails && (
                              <p>
                                <span className="font-semibold text-foreground">Birth:</span>{" "}
                                {appointment.birthDetails}
                              </p>
                            )}
                            {appointment.birthPlace && (
                              <p>
                                <span className="font-semibold text-foreground">Birth Place:</span>{" "}
                                {appointment.birthPlace}
                              </p>
                            )}
                          </div>
                        )}

                        {(appointment.paypalOrderId || appointment.paypalCaptureId) && (
                          <div className="mt-2 text-xs font-mono text-muted-foreground flex flex-wrap gap-4">
                            {appointment.paypalOrderId && (
                              <span>Order: {appointment.paypalOrderId}</span>
                            )}
                            {appointment.paypalCaptureId && (
                              <span>Capture: {appointment.paypalCaptureId}</span>
                            )}
                          </div>
                        )}

                        {appointment.paymentFailureReason && (
                          <div className="mt-2 text-xs text-destructive">
                            Payment Note: {appointment.paymentFailureReason}
                          </div>
                        )}

                        {appointment.message && (
                          <div className="mt-4 pt-4 border-t">
                            <p className="text-sm text-muted-foreground">Message</p>
                            <p className="text-sm">{appointment.message}</p>
                          </div>
                        )}

                        <div className="mt-4 pt-4 border-t flex gap-2 flex-wrap">
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 text-white"
                            onClick={() =>
                              window.open(
                                getAdminWhatsAppUrl({
                                  phone: appointment.phone,
                                  name: appointment.name,
                                  consultationType: appointment.consultationType,
                                  date: appointment.date,
                                  time: appointment.time,
                                }),
                                "_blank"
                              )
                            }
                          >
                            <SiWhatsapp className="w-4 h-4 mr-2" />
                            WhatsApp Client
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              window.open(
                                getAdminEmailUrl({
                                  email: appointment.email,
                                  name: appointment.name,
                                  consultationType: appointment.consultationType,
                                  date: appointment.date,
                                  time: appointment.time,
                                }),
                                "_blank"
                              )
                            }
                          >
                            <Mail className="w-4 h-4 mr-2" />
                            Email Client
                          </Button>
                          {appointment.status === "pending" && (
                            <>
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => updateAppointmentStatus(appointment.id, "accepted")}
                                disabled={updatingId === appointment.id}
                              >
                                <Check className="w-4 h-4 mr-2" />
                                Accept
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => updateAppointmentStatus(appointment.id, "declined")}
                                disabled={updatingId === appointment.id}
                              >
                                <X className="w-4 h-4 mr-2" />
                                Decline
                              </Button>
                            </>
                          )}
                          {appointment.status === "accepted" && (
                            <>
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => startMeeting(appointment.id)}
                              >
                                <Video className="w-4 h-4 mr-2" />
                                Start Video Meeting
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateAppointmentStatus(appointment.id, "completed")}
                                disabled={updatingId === appointment.id}
                              >
                                Mark Complete
                              </Button>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <SEOHead
        title="Book Your Consultation - Vedic Intuition"
        description="Book a personalized Vedic Astrology or Vaastu consultation with Aacharya Om Shah and pay securely via PayPal."
        keywords={[
          "Book Astrology Consultation",
          "Online Astrologer Appointment",
          "Vastu Consultation",
        ]}
      />
      <div className="min-h-screen bg-background">
        <div className="vedic-header py-10 md:py-10">
          <div className="container mx-auto px-4 lg:px-8 text-center relative z-10">
            <h1 className="font-serif text-4xl md:text-5xl font-bold mb-4">
              Book Your Consultation
            </h1>
            <p className="text-white/90 text-lg max-w-2xl mx-auto">
              Get personalized astrology guidance from our expert Astrologers
            </p>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 lg:px-8 py-12">
          <ConsultationBookingSection preselectedServiceQuery={serviceQuery} />
        </div>
      </div>
    </>
  );
}
