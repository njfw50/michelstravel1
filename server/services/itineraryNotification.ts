/**
 * Lembrete pré-voo (7 dias) — Lote 3 da Jornada Única, 21/dez/2026.
 *
 * Fail-closed e honesto (gate 18/dez/2026): sem SMTP configurado,
 * o lembrete NÃO é enviado e o log diz a verdade
 * (itinerary_reminder_due = devido, não enviado). Com SMTP, o
 * lembrete transacional sai por e-mail e só então grava
 * itinerary_reminder_sent. Um "due" antigo não bloqueia o envio
 * quando o SMTP passar a existir; um "sent" bloqueia duplicidade.
 *
 * A partida é derivada dos trechos (slices) quando o flightData
 * não traz departureTime no topo — antes, reserva só com slices
 * nunca entrava na janela do lembrete.
 */
import { db } from "../db";
import { bookings, bookingLogs } from "@shared/schema";
import { eq, and, inArray } from "drizzle-orm";
import { isSmtpConfigured, sendPlainEmail } from "./emailService";

const NOTIFICATION_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check every hour
let notificationLoopStarted = false;

/** Horário de partida real: topo do flightData ou 1º segmento. */
export function bookingDepartureTime(flightData: any): string | null {
  if (flightData?.departureTime) return flightData.departureTime;
  const first = flightData?.slices?.[0]?.segments?.[0];
  return first?.departureTime || null;
}

/** Janela do lembrete: partida entre 7 e 8 dias a partir de agora. */
export function isReminderDue(departure: Date, now: Date): boolean {
  const start = now.getTime() + 7 * 24 * 60 * 60 * 1000;
  const end = now.getTime() + 8 * 24 * 60 * 60 * 1000;
  const t = departure.getTime();
  return Number.isFinite(t) && t >= start && t < end;
}

export function buildReminderEmail(booking: any): { subject: string; text: string } {
  const fd = booking.flightData || {};
  const departure = bookingDepartureTime(fd);
  const departureLabel = departure
    ? new Date(departure).toLocaleString("pt-BR", {
        weekday: "long", day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : "";
  const route = fd.origin && fd.destination ? `${fd.origin} → ${fd.destination}` : "";
  const reference = booking.referenceCode || "";
  const locator = booking.duffelBookingReference || "";
  return {
    subject: `Sua viagem está chegando — ${reference} | Michel's Travel`,
    text: [
      "Olá! Sua viagem com a Michel's Travel está chegando.",
      "",
      route ? `Voo: ${route}` : null,
      departureLabel ? `Partida: ${departureLabel}` : null,
      reference ? `Código da reserva (Michel's Travel): ${reference}` : null,
      locator ? `Localizador da companhia (PNR): ${locator}` : null,
      "",
      "Check-in online geralmente abre 24–48h antes da partida, no site/app da companhia, com o localizador e o sobrenome do passageiro.",
      "Chegue ao aeroporto 3h antes de voos internacionais e 2h antes de voos domésticos, com documento válido.",
      "",
      "Precisa de ajuda? contato@michelstravel.com · WhatsApp +1 (862) 350-1161",
      "Michel's Travel, Newark, NJ, USA",
    ].filter((line): line is string => line !== null).join("\n"),
  };
}

async function checkAndSendItineraryReminders() {
  console.log("[ITINERARY NOTIFICATION] Checking for upcoming trips...");

  try {
    const confirmedBookings = await db.select()
      .from(bookings)
      .where(inArray(bookings.status, ["confirmed", "completed"]));

    const now = new Date();

    for (const booking of confirmedBookings) {
      const flightData = booking.flightData as any;
      const departureTime = bookingDepartureTime(flightData);
      if (!departureTime) continue;

      const departureDate = new Date(departureTime);
      if (!isReminderDue(departureDate, now)) continue;

      const logs = await db.select()
        .from(bookingLogs)
        .where(
          and(
            eq(bookingLogs.bookingId, booking.id),
            inArray(bookingLogs.event, ["itinerary_reminder_due", "itinerary_reminder_sent"]),
          ),
        );
      const alreadySent = logs.some((l) => l.event === "itinerary_reminder_sent");
      if (alreadySent) continue;
      const alreadyDue = logs.some((l) => l.event === "itinerary_reminder_due");

      // Com SMTP: tenta enviar de verdade (transacional da reserva).
      // Sem SMTP: nem tenta — registra devido/não enviado uma vez.
      let sent = false;
      if (isSmtpConfigured()) {
        const email = buildReminderEmail(booking);
        sent = await sendPlainEmail({
          to: booking.contactEmail,
          subject: email.subject,
          text: email.text,
        });
      }

      if (sent) {
        console.log(`[ITINERARY NOTIFICATION] 7-day reminder SENT for booking ${booking.referenceCode}`);
        await db.insert(bookingLogs).values({
          bookingId: booking.id,
          event: "itinerary_reminder_sent",
          message: `7-day pre-flight reminder sent by email for booking ${booking.referenceCode}`,
          metadata: {
            sentAt: new Date().toISOString(),
            departureTime,
          },
        });
        continue;
      }

      if (!alreadyDue) {
        console.log(`[ITINERARY NOTIFICATION] 7-day reminder DUE (not sent, SMTP unavailable) for booking ${booking.referenceCode}`);
        await db.insert(bookingLogs).values({
          bookingId: booking.id,
          event: "itinerary_reminder_due",
          message: `7-day pre-flight reminder due for booking ${booking.referenceCode} — not sent (SMTP not configured or send failed)`,
          metadata: {
            dueAt: new Date().toISOString(),
            departureTime,
          },
        });
        await db.insert(bookingLogs).values({
          bookingId: booking.id,
          event: "check-in_dashboard_alert",
          message: "Check-in is nearing availability. Please check the airline website soon.",
        });
      }
    }
  } catch (error) {
    console.error("[ITINERARY NOTIFICATION] Error in loop:", error);
  }
}

export function startItineraryNotificationLoop() {
  if (notificationLoopStarted) return;
  notificationLoopStarted = true;

  const run = async () => {
    await checkAndSendItineraryReminders();
    setTimeout(run, NOTIFICATION_CHECK_INTERVAL_MS);
  };

  // Initial delay of 30 seconds
  setTimeout(run, 30_000);
}
