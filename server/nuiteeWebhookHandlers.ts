// P4: webhook Nuitee fecha o ciclo — claim durável, lookup, estado honesto
// (pendente ≠ confirmado; confirmado ≠ emitido sem bilhete/confirmação),
// e-mail na transição. Sandbox nunca confirma produção e vice-versa.
import { db } from "./db";
import { bookings, nuiteeWebhookEvents } from "@shared/schema";
import { eq, or } from "drizzle-orm";
import { handleNuiteeWebhook, parseNuiteeWebhookEvent } from "./services/nuitee";
import { gateForProvider } from "./services/providerRegistry";
import { storage } from "./storage";
import { maybeSendIssuedConfirmation } from "./services/emailService";

export function mapNuiteeEvent(eventName: string | null): { status?: string; ticketStatus?: string } {
  switch (eventName) {
    case "flight.book.confirmed": return { status: "confirmed" };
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
  const eventKey = event.eventId ?? `hash:${rawBody.length}:${event.eventName ?? "unknown"}`;
  // Claim durável antes de processar (retry não duplica).
  try {
    const claimed = await db.insert(nuiteeWebhookEvents)
      .values({ eventId: eventKey, eventType: event.eventName ?? "unknown", bookingId: event.bookingId })
      .onConflictDoNothing().returning();
    if (!claimed.length) return { http: 200, body: { received: true, duplicate: true } };
  } catch {
    // Sem tabela ainda (migration pendente): dedupe em memória já feito.
    if (result.duplicate) return { http: 200, body: { received: true, duplicate: true } };
  }
  try {
    const g = await gateForProvider("nuitee");
    const modeIsTest = g.mode !== "production";
    if (event.sandbox !== modeIsTest) return { http: 200, body: { received: true, ignored: "mode_mismatch" } };
    const conds = [];
    if (event.bookingId) conds.push(eq(bookings.providerBookingId, event.bookingId));
    if (event.clientReference) conds.push(eq(bookings.referenceCode, event.clientReference));
    if (!conds.length) return { http: 200, body: { received: true, unmatched: true } };
    const [booking] = await db.select().from(bookings).where(or(...conds)).limit(1);
    if (!booking) return { http: 200, body: { received: true, unmatched: true } };
    const mapped = mapNuiteeEvent(event.eventName);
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
    // Falha transitória: libera claim p/ retry da Nuitee reentregar.
    await db.delete(nuiteeWebhookEvents).where(eq(nuiteeWebhookEvents.eventId, eventKey)).catch(() => {});
    console.error("[NUITEE WEBHOOK] processing error:", e?.message);
    return { http: 500, body: { error: "Webhook processing error" } };
  }
}
export { parseNuiteeWebhookEvent };
