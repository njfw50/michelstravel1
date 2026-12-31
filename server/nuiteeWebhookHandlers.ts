// P4: webhook Nuitee fecha o ciclo — claim durável, lookup, estado honesto
// (pendente ≠ confirmado; flight.book.confirmed = emitido/bilhete),
// e-mail na transição. Sandbox nunca confirma produção e vice-versa.
// Evento ignorado (tipo desconhecido, modo divergente, reserva ainda
// inexistente) NÃO queima claim nem dedupe: a reentrega processa
// quando o estado alcançar o evento (Léo/Marina 30/dez/2026).
import { createHash } from "node:crypto";
import { db } from "./db";
import { bookings, nuiteeWebhookEvents } from "@shared/schema";
import { eq, or } from "drizzle-orm";
import { handleNuiteeWebhook, parseNuiteeWebhookEvent, forgetNuiteeWebhookEvent } from "./services/nuitee";
import { gateForProvider } from "./services/providerRegistry";
import { storage } from "./storage";
import { maybeSendIssuedConfirmation } from "./services/emailService";

export function mapNuiteeEvent(eventName: string | null): { status?: string; ticketStatus?: string } {
  switch (eventName) {
    // Confirmado pela companhia = bilhete emitido.
    case "flight.book.confirmed": return { status: "confirmed", ticketStatus: "issued" };
    case "flight.book.cancelled": case "booking.cancel": return { status: "cancelled", ticketStatus: "cancelled" };
    case "booking.book": return { status: "confirmed" };
    case "booking.book.hotelConfirmationNumber": return { status: "confirmed", ticketStatus: "issued" };
    case "booking.checkinInstruction": return {};
    case "booking.prebook_error": case "booking.book_error": return { status: "attention" };
    default: return {};
  }
}

export async function processNuiteeWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>):
  Promise<{ http: number; body: any }> {
  const result = handleNuiteeWebhook(rawBody, headers);
  if (!result.ok) return { http: result.code === "unauthorized" ? 401 : 400, body: { error: "webhook not configured or unauthorized" } };
  const event = result.event;
  const eventKey = event.eventId ?? `hash:${createHash("sha256").update(rawBody).digest("hex")}`;
  // Ignorado não queima claim/dedupe: libera p/ reentrega futura.
  const ignored = (reason: string) => {
    forgetNuiteeWebhookEvent(event, rawBody);
    return { http: 200, body: { received: true, ignored: reason } };
  };
  try {
    const mapped = mapNuiteeEvent(event.eventName);
    if (!mapped.status && !mapped.ticketStatus) return ignored("unknown_event");
    const g = await gateForProvider("nuitee");
    const modeIsTest = g.mode !== "production";
    if (event.sandbox !== modeIsTest) return ignored("mode_mismatch");
    const conds = [];
    if (event.bookingId) conds.push(eq(bookings.providerBookingId, event.bookingId));
    if (event.clientReference) conds.push(eq(bookings.referenceCode, event.clientReference));
    if (!conds.length) return ignored("unmatched");
    const [booking] = await db.select().from(bookings).where(or(...conds)).limit(1);
    if (!booking) return ignored("unmatched");
    // Claim durável só agora (evento conhecido, modo certo, reserva
    // encontrada): retry não duplica, ignorado não queima.
    try {
      const claimed = await db.insert(nuiteeWebhookEvents)
        .values({ eventId: eventKey, eventType: event.eventName ?? "unknown", bookingId: event.bookingId })
        .onConflictDoNothing().returning();
      if (!claimed.length) return { http: 200, body: { received: true, duplicate: true } };
    } catch {
      // Sem tabela ainda (migration pendente): dedupe em memória decide.
      if (result.duplicate) return { http: 200, body: { received: true, duplicate: true } };
    }
    // Hotel confirmation number extraído sem logar payload.
    let hotelConf: string | null = null;
    try { const parsed = JSON.parse(rawBody.toString("utf8")); const resp = typeof parsed.response === "string" ? JSON.parse(parsed.response) : parsed.response; hotelConf = resp?.hotelConfirmationNumber ?? resp?.data?.hotelConfirmationNumber ?? null; } catch {}
    const updates: any = { ...mapped, lastProviderWebhookAt: new Date() };
    if (event.bookingId && !booking.providerBookingId) updates.providerBookingId = event.bookingId;
    if (hotelConf) updates.providerBookingReference = hotelConf;
    const updated = await storage.updateBooking(booking.id, updates);
    if (updated && (updated as any).ticketStatus === "issued") {
      await maybeSendIssuedConfirmation(updated as any, async () => { await storage.updateBooking(booking.id, { confirmationEmailSent: true } as any); }).catch(() => false);
    }
    return { http: 200, body: { received: true, duplicate: false } };
  } catch (e: any) {
    // Falha transitória: libera claim+dedupe p/ retry reentregar.
    await db.delete(nuiteeWebhookEvents).where(eq(nuiteeWebhookEvents.eventId, eventKey)).catch(() => {});
    forgetNuiteeWebhookEvent(event, rawBody);
    console.error("[NUITEE WEBHOOK] processing error:", e?.message);
    return { http: 500, body: { error: "Webhook processing error" } };
  }
}
export { parseNuiteeWebhookEvent };
