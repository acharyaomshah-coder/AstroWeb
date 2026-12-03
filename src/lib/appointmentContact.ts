export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function buildConsultationFollowUpMessage(params: {
  name: string;
  consultationType: string;
  date: string;
  time: string;
}): string {
  return `Hi ${params.name},

Aacharya Om Shah this side from Vedic Intuition. You have booked a ${params.consultationType} consultation on ${params.date} at ${params.time}. We are going to have our session at the scheduled time, and I will share the Google Meet link with you shortly.

Warm regards,
Aacharya Om Shah
Vedic Intuition`;
}

export function getAdminWhatsAppUrl(params: {
  phone: string;
  name: string;
  consultationType: string;
  date: string;
  time: string;
}): string {
  const normalizedPhone = normalizeWhatsAppPhone(params.phone);
  const message = buildConsultationFollowUpMessage(params);
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

export function getAdminEmailUrl(params: {
  email: string;
  name: string;
  consultationType: string;
  date: string;
  time: string;
}): string {
  const subject = `Your ${params.consultationType} Consultation - Vedic Intuition`;
  const body = buildConsultationFollowUpMessage(params);
  const query = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: params.email,
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${query.toString()}`;
}
