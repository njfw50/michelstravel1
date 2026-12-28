
import { getStripeSync, getUncachableStripeClient } from './stripeClient';
import { collectKnownWebhookSecrets, verifyStripeWebhookEvent } from './services/stripeWebhook';
import { db } from './db';
import { bookings, bookingLogs, stripeWebhookEvents } from '@shared/schema';
import { eq } from 'drizzle-orm';
import { sendBookingConfirmationEmail } from './services/emailService';
import { createDuffelOrder, resolveOfferPassengerId, type DuffelPassenger } from './services/duffel';
import { sanitizePassengersForRetention } from './services/passengerPrivacy';

async function fetchReceiptUrl(paymentIntentId: string): Promise<string | null> {
  try {
    const stripe = await getUncachableStripeClient();
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ['latest_charge'],
    });
    const charge = pi.latest_charge as any;
    return charge?.receipt_url || null;
  } catch (err: any) {
    console.warn(`[WEBHOOK] Could not fetch receipt URL for ${paymentIntentId}:`, err?.message);
    return null;
  }
}

function mapPassengersToDuffelFormat(passengerDetails: any[], contactEmail: string, contactPhone: string, offerPassengers?: any[]): DuffelPassenger[] {
  return passengerDetails.map((p: any, idx: number) => ({
    passengerId: resolveOfferPassengerId(offerPassengers, idx, p) as string,
    title: p.title || (p.gender === 'f' ? 'ms' : 'mr'),
    givenName: p.firstName || p.givenName || p.given_name || '',
    familyName: p.lastName || p.familyName || p.family_name || '',
    bornOn: p.dateOfBirth || p.bornOn || p.born_on || '',
    gender: (p.gender === 'male' || p.gender === 'm') ? 'm' : 'f',
    email: p.email || contactEmail,
    phoneNumber: p.phone || p.phoneNumber || contactPhone || '',
    documentType: p.documentType || p.document_type || 'passport',
    documentNumber: p.documentNumber || p.passportNumber || p.passport_number || '',
    documentExpiryDate: p.documentExpiryDate || p.passportExpiryDate || '',
    documentIssuingCountry: p.documentIssuingCountry || p.passportIssuingCountry || p.nationality || '',
    passportNumber: p.passportNumber || p.passport_number || '',
    passportExpiryDate: p.passportExpiryDate || '',
    passportIssuingCountry: p.passportIssuingCountry || '',
    nationality: p.nationality || '',
    type: p.type || 'adult',
  }));
}

async function redactBookingPassengerDetails(bookingId: string, passengerDetails: any[]) {
  const retainedPassengers = sanitizePassengersForRetention(passengerDetails);

  await db.update(bookings)
    .set({ passengerDetails: retainedPassengers })
    .where(eq(bookings.id, bookingId));

  return retainedPassengers;
}

/** Booking timeline log. Logging must never break fulfillment, so failures are swallowed. */
async function logBookingEvent(bookingId: string, event: string, message: string, metadata?: Record<string, unknown>) {
  try {
    await db.insert(bookingLogs).values({
      bookingId,
      event,
      message,
      metadata: metadata ?? null,
    });
  } catch (err: any) {
    console.warn(`[WEBHOOK] Could not write booking log ${event} for #${bookingId}:`, err?.message);
  }
}

/**
 * Idempotency ledger (guard #1): claim a Stripe event id before fulfillment.
 * Returns true when this delivery owns the event; false when the event id
 * was already claimed (Stripe redelivery) and the caller must skip it.
 */
async function claimStripeEvent(eventId: string, eventType: string, bookingId: string | null): Promise<boolean> {
  const [row] = await db.insert(stripeWebhookEvents)
    .values({ eventId, eventType, bookingId })
    .onConflictDoNothing()
    .returning();
  return Boolean(row);
}

/** Release a claim so a Stripe retry can re-process after a fulfillment failure. */
async function releaseStripeEventClaim(eventId: string) {
  try {
    await db.delete(stripeWebhookEvents).where(eq(stripeWebhookEvents.eventId, eventId));
  } catch (err: any) {
    console.warn(`[WEBHOOK] Could not release claim for event ${eventId}:`, err?.message);
  }
}

function extractBookingId(event: any): string | null {
  const obj = event?.data?.object ?? {};
  return obj.metadata?.bookingId || obj.client_reference_id || null;
}

/**
 * Fail-closed: the payment is captured, but no Duffel order exists.
 * The booking stays confirmed+paid (money taken) with a VISIBLE failure —
 * ticketStatus 'failed' + ticketError + timeline log — so an admin sees it
 * instead of a booking that looks fine with no ticket.
 */
async function markTicketFailed(bookingId: string, flightData: any, errorMessage: string) {
  console.error(`[WEBHOOK] Failed to create Duffel order for booking #${bookingId}: ${errorMessage}`);
  await db.update(bookings)
    .set({
      ticketStatus: 'failed',
      flightData: {
        ...flightData,
        ticketIssued: false,
        ticketError: errorMessage,
      },
    })
    .where(eq(bookings.id, bookingId));
  await logBookingEvent(bookingId, 'order_failed', `Duffel order failed: ${errorMessage}`, { ticketError: errorMessage });
}

/**
 * Shared fulfillment for every "payment succeeded" Stripe event
 * (checkout.session.completed AND payment_intent.succeeded — Stripe sends
 * both for one Checkout payment, and either may arrive first).
 *
 * - Marks the booking confirmed+paid (idempotent).
 * - Creates the Duffel order even if the client closed the tab after paying
 *   — this webhook, not the front-end verify-payment, is the source of truth.
 *   verify-payment stays as a fallback for deliveries that never arrive.
 * - Duffel orders are created in TEST mode too: the Duffel client follows
 *   the active test/live token (same as verify-payment, which never gated
 *   on test mode), so a test booking yields a TEST order — no real ticket,
 *   no real charge.
 * - Idempotency guard #2: if the booking already has a duffelOrderId
 *   (other event already fulfilled it, or verify-payment raced us),
 *   the Duffel order is NOT created again.
 */
async function fulfillPaidBooking(opts: {
  bookingId: string;
  paymentIntentId: string;
  receiptUrl?: string | null;
}): Promise<void> {
  const { bookingId, paymentIntentId, receiptUrl } = opts;

  // Re-read fresh: a redelivered event, or verify-payment racing us, may
  // already have confirmed this booking and created its Duffel order.
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking) {
    console.warn(`[WEBHOOK] Booking #${bookingId} not found — cannot fulfill payment ${paymentIntentId}`);
    return;
  }

  const [updated] = await db.update(bookings)
    .set({
      status: 'confirmed',
      stripePaymentStatus: 'paid',
      stripePaymentIntentId: paymentIntentId,
      ...(receiptUrl ? { stripeReceiptUrl: receiptUrl } : {}),
    })
    .where(eq(bookings.id, bookingId))
    .returning();

  if (!updated) return;

  console.log(`[WEBHOOK] Booking #${bookingId} confirmed (payment successful)${receiptUrl ? ' - receipt URL saved' : ''}`);
  await logBookingEvent(bookingId, 'payment_confirmed', `Payment confirmed via Stripe webhook (${paymentIntentId})`, { paymentIntentId });

  // Guard #2 — never create a second Duffel order for one booking.
  if (booking.duffelOrderId || updated.duffelOrderId) {
    console.log(`[WEBHOOK] Booking #${bookingId} already has Duffel order ${updated.duffelOrderId || booking.duffelOrderId} — skipping creation`);
  } else {
    const flightData = updated.flightData as any;
    const offerId = flightData?.id;

    if (!offerId) {
      await markTicketFailed(bookingId, flightData, 'No Duffel offer id on booking — cannot create order');
    } else {
      try {
        const passengers = (updated.passengerDetails as any[]) || [];
        const duffelPassengers = mapPassengersToDuffelFormat(
          passengers,
          updated.contactEmail,
          updated.contactPhone || '',
          flightData.passengers
        );

        /* Serviços (bagagem extra) selecionados no checkout entram
           na ordem; o valor pago à Duffel é o total exato da oferta
           + serviços, calculado dentro de createDuffelOrder. */
        const baggageSelections = Array.isArray(flightData.baggageSelections)
          ? flightData.baggageSelections
              .filter((b: any) => b?.serviceId && b?.quantity > 0)
              .map((b: any) => ({ serviceId: b.serviceId, quantity: b.quantity }))
          : [];
        console.log(`[WEBHOOK] Creating Duffel order for booking #${bookingId}, offer: ${offerId}, services: ${baggageSelections.length}`);
        const duffelResult = await createDuffelOrder(offerId, duffelPassengers, baggageSelections);

        if (duffelResult) {
          const retainedPassengers = await redactBookingPassengerDetails(bookingId, passengers);
          /* Fail-closed: "issued" só com e-ticket verificado nos
             documents da ordem. Ordem sem documento fica 'pending'
             (sync/webhook completam) e NENHUM e-mail de confirmação
             sai até o bilhete constar. */
          const ticketIssued = duffelResult.ticketNumbers.length > 0;
          await db.update(bookings)
            .set({
              duffelOrderId: duffelResult.orderId,
              duffelBookingReference: duffelResult.bookingReference,
              ticketStatus: ticketIssued ? 'issued' : 'pending',
              ...(ticketIssued ? { ticketNumber: duffelResult.ticketNumbers.join(', ') } : {}),
              passengerDetails: retainedPassengers,
              flightData: {
                ...flightData,
                duffelOrderId: duffelResult.orderId,
                duffelBookingReference: duffelResult.bookingReference,
                ticketIssued,
              },
            })
            .where(eq(bookings.id, bookingId));
          if (!ticketIssued) {
            await logBookingEvent(bookingId, 'order_pending_ticket', `Duffel order ${duffelResult.orderId} created without e-ticket documents yet`, { duffelOrderId: duffelResult.orderId });
          }
          await logBookingEvent(bookingId, 'order_created', `Duffel order created: ${duffelResult.orderId} (Ref: ${duffelResult.bookingReference})`, { duffelOrderId: duffelResult.orderId, duffelRef: duffelResult.bookingReference });
          console.log(`[WEBHOOK] Duffel order created for booking #${bookingId}: ${duffelResult.orderId} (ref: ${duffelResult.bookingReference})`);
        } else {
          await markTicketFailed(bookingId, flightData, 'Failed to create Duffel order after payment');
        }
      } catch (duffelError: any) {
        console.error(`[WEBHOOK] Duffel order creation error for booking #${bookingId}:`, duffelError?.message || duffelError);
        await markTicketFailed(bookingId, flightData, duffelError?.message || 'Unknown Duffel error');
      }
    }
  }

  // Confirmation email — once, and ONLY with a verified e-ticket.
  // Pagamento aprovado sem emissão NÃO gera "Booking Confirmed":
  // a resolução do cliente é o documento da agência com localizador
  // e e-ticket (ordem do presidente, 17/dez/2026).
  const [fresh] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (fresh && !fresh.confirmationEmailSent && fresh.ticketStatus === 'issued' && fresh.ticketNumber) {
    const safePassengers = sanitizePassengersForRetention((fresh.passengerDetails as any[]) || []);
    sendBookingConfirmationEmail({
      referenceCode: fresh.referenceCode || `MT-${fresh.id}`,
      contactEmail: fresh.contactEmail,
      contactPhone: fresh.contactPhone,
      totalPrice: fresh.totalPrice,
      currency: fresh.currency || 'USD',
      status: 'confirmed',
      flightData: fresh.flightData,
      passengerDetails: safePassengers,
      createdAt: fresh.createdAt?.toString() || new Date().toISOString(),
      bookingReference: fresh.duffelBookingReference,
      ticketNumbers: fresh.ticketNumber ? fresh.ticketNumber.split(',').map((t) => t.trim()).filter(Boolean) : [],
    }).then((sent) => {
      /* Só marca enviado se o SMTP aceitou; sem SMTP o e-mail fica
         pendente e pode ser reenviado, nunca dado como entregue. */
      if (!sent) return;
      db.update(bookings)
        .set({ confirmationEmailSent: true })
        .where(eq(bookings.id, bookingId))
        .execute()
        .catch(() => {});
    }).catch(err => console.error('[WEBHOOK] Email send failed:', err));
  }
}

export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. ' +
        'This usually means express.json() parsed the body before reaching this handler. ' +
        'FIX: Ensure webhook route is registered BEFORE app.use(express.json()).'
      );
    }

    // Verificação PRÓPRIA com todos os secrets conhecidos (endpoint nosso
    // do modo ativo, env, tabela gerenciada). Antes era só o secret único
    // do stripe-replit-sync — evento de teste assinado com outro secret
    // era rejeitado e a reserva ficava pending (MT-H39RJ3). Fail-closed:
    // nenhuma assinatura confere, nenhum fulfillment.
    const secrets = await collectKnownWebhookSecrets();
    const verified = verifyStripeWebhookEvent(payload, signature, secrets);

    // Sync de dados (stripe.*) vira best-effort: ele valida com o secret
    // único dele e pode rejeitar entrega legítima de outro endpoint;
    // isso não pode derrubar o fulfillment já verificado acima.
    try {
      const sync = await getStripeSync();
      await sync.processWebhook(payload, signature);
    } catch (syncErr: any) {
      console.warn('[WEBHOOK] stripe-replit-sync não espelhou o evento (fulfillment segue):', syncErr?.message);
    }

    const event = verified as any;
    if (!event?.id || !event?.type) {
      throw new Error('Stripe webhook event is missing id/type');
    }

    // Idempotency guard #1 (by Stripe event id): a redelivery is acked
    // without re-running fulfillment, so one payment can never mint two
    // Duffel orders.
    const claimed = await claimStripeEvent(event.id, event.type, extractBookingId(event));
    if (!claimed) {
      console.log(`[WEBHOOK] Duplicate event ${event.id} (${event.type}) — already processed, skipping`);
      return;
    }

    try {
      await WebhookHandlers.handleEvent(event);
    } catch (err) {
      // Release the claim so a Stripe retry can re-process. Guard #2
      // (duffelOrderId) still prevents a duplicate Duffel order if
      // fulfillment partially succeeded before the failure.
      await releaseStripeEventClaim(event.id);
      throw err;
    }
  }

  static async handleEvent(event: any): Promise<void> {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const bookingId = session.metadata?.bookingId || session.client_reference_id;

        if (bookingId) {
          const piId = session.payment_intent || session.id;
          const receiptUrl = (piId && piId.startsWith('pi_')) ? await fetchReceiptUrl(piId) : null;
          await fulfillPaidBooking({ bookingId, paymentIntentId: piId, receiptUrl });
        }
        break;
      }

      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object;
        const bookingId = paymentIntent.metadata?.bookingId;

        if (bookingId) {
          const latestCharge = paymentIntent.latest_charge;
          let receiptUrl: string | null = null;
          if (typeof latestCharge === 'object' && latestCharge?.receipt_url) {
            receiptUrl = latestCharge.receipt_url;
          } else if (typeof latestCharge === 'string') {
            receiptUrl = await fetchReceiptUrl(paymentIntent.id);
          }
          await fulfillPaidBooking({ bookingId, paymentIntentId: paymentIntent.id, receiptUrl });
        }
        break;
      }

      case 'checkout.session.expired': {
        const session = event.data.object;
        const bookingId = session.metadata?.bookingId || session.client_reference_id;

        if (bookingId) {
          const id = bookingId;
            if (id) {
            await db.update(bookings)
              .set({ status: 'expired', stripePaymentStatus: 'expired' })
              .where(eq(bookings.id, id));
            console.log(`[WEBHOOK] Booking #${id} expired (checkout session expired)`);
          }
        }
        break;
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object;
        const [booking] = await db.select().from(bookings)
          .where(eq(bookings.stripePaymentIntentId, paymentIntent.id))
          .limit(1);

        if (booking) {
          await db.update(bookings)
            .set({ stripePaymentStatus: 'failed' })
            .where(eq(bookings.id, booking.id));
          console.log(`[WEBHOOK] Booking #${booking.id} payment failed`);
        }
        break;
      }

      case 'charge.succeeded': {
        const charge = event.data.object;
        const paymentIntentId = charge.payment_intent;
        const chargeReceiptUrl = charge.receipt_url;

        if (paymentIntentId && chargeReceiptUrl) {
          const [booking] = await db.select().from(bookings)
            .where(eq(bookings.stripePaymentIntentId, paymentIntentId))
            .limit(1);

          if (booking && !booking.stripeReceiptUrl) {
            await db.update(bookings)
              .set({ stripeReceiptUrl: chargeReceiptUrl })
              .where(eq(bookings.id, booking.id));
            console.log(`[WEBHOOK] Receipt URL saved for booking #${booking.id}`);
          }
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object;
        const paymentIntentId = charge.payment_intent;

        if (paymentIntentId) {
          const [booking] = await db.select().from(bookings)
            .where(eq(bookings.stripePaymentIntentId, paymentIntentId))
            .limit(1);

          if (booking) {
            await db.update(bookings)
              .set({ status: 'refunded', stripePaymentStatus: 'refunded' })
              .where(eq(bookings.id, booking.id));
            console.log(`[WEBHOOK] Booking #${booking.id} refunded`);
          }
        }
        break;
      }

      default:
        break;
    }
  }
}
