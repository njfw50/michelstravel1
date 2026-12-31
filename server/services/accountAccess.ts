/**
 * accountAccess — autorização de conta/reservas (P0 2026-12-12).
 *
 * Regras fail-closed:
 * - O usuário da sessão é a linha do banco (passport local/GitHub):
 *   `user.id`. O formato legado do Replit OIDC (`user.claims.sub`) é
 *   só fallback — nunca a única fonte, senão perfil/minhas viagens
 *   dão 401 para quem está logado.
 * - Acesso a uma reserva: admin, dono (`booking.userId === userId`)
 *   ou prova de hóspede (código de referência + e-mail de contato).
 *   Reserva de hóspede (`userId` nulo) NÃO é pública: sem prova, nega.
 * - Nada de segredo/internalidade no JSON para o navegador:
 *   `passwordHash`/ids do Stripe do usuário e comissão/intent da
 *   reserva ficam no servidor.
 */

export interface BookingProof {
  referenceCode?: unknown;
  contactEmail?: unknown;
  reference?: unknown;
  email?: unknown;
}

export interface BookingAccessTarget {
  userId?: string | null;
  referenceCode?: string | null;
  contactEmail?: string | null;
}

export function getRequestUserId(user: unknown): string | null {
  const u = user as { id?: unknown; claims?: { sub?: unknown } } | null | undefined;
  if (typeof u?.id === "string" && u.id) return u.id;
  if (typeof u?.claims?.sub === "string" && u.claims.sub) return u.claims.sub;
  return null;
}

function normalizeReference(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function hasBookingAccess(args: {
  userId?: string | null;
  isAdmin?: boolean;
  booking: BookingAccessTarget;
  proof?: BookingProof | null;
}): boolean {
  const { userId, isAdmin, booking, proof } = args;
  if (isAdmin) return true;
  if (userId && booking.userId && booking.userId === userId) return true;

  const reference = normalizeReference(proof?.referenceCode ?? proof?.reference);
  const email = normalizeEmail(proof?.contactEmail ?? proof?.email);
  if (!reference || !email) return false;
  return (
    reference === normalizeReference(booking.referenceCode) &&
    email === normalizeEmail(booking.contactEmail)
  );
}

const BOOKING_INTERNAL_FIELDS = [
  "commissionRate",
  "commissionAmount",
  "stripePaymentIntentId",
  "providerBookingId",
  "providerPrebookId",
  "providerTransactionId",
  // White-label total: fornecedor nunca nomeado ao cliente.
  "provider",
  "providerBookingReference",
  "duffelOrderId",
  "duffelBookingReference",
] as const;

export function publicBooking<T extends Record<string, unknown>>(booking: T): T {
  const copy: Record<string, unknown> = { ...booking };
  // Localizador da companhia sai com nome neutro; modo de checkout diz
  // ao cliente como paga/emite, sem nomear fornecedor.
  const locator = booking.providerBookingReference ?? booking.duffelBookingReference;
  if (typeof locator === "string" && locator) copy.bookingReference = locator;
  if (booking.provider === "nuitee") copy.checkoutMode = "direct";
  for (const field of BOOKING_INTERNAL_FIELDS) delete copy[field];
  if (copy.flightData && typeof copy.flightData === "object") {
    const fd: Record<string, unknown> = { ...(copy.flightData as Record<string, unknown>) };
    delete fd.provider; delete fd.providerOfferId; delete fd.duffelOrderId;
    copy.flightData = fd;
  }
  /* Número de bilhete só sai se for número real (10+ dígitos). O
     documento da companhia de teste devolve "1" e isso apareceu como
     "NÚMERO DO BILHETE ELETRÔNICO: 1" na tela do presidente
     (21/dez/2026). Sem número real: null, nunca placeholder. */
  if (typeof copy.ticketNumber === "string") {
    const real = copy.ticketNumber
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{10,}$/.test(s.replace(/[\s-]/g, "")));
    copy.ticketNumber = real.length ? real.join(", ") : null;
  }
  return copy as T;
}

export interface PublicUser {
  id: string;
  email: string | null;
  displayName: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  profileImageUrl: string | null;
  role: string | null;
  isAdmin: boolean;
  githubUsername: string | null;
  createdAt: unknown;
  updatedAt: unknown;
}

export function publicUser(user: Record<string, unknown> | null | undefined): PublicUser | null {
  if (!user) return null;
  const displayName = typeof user.displayName === "string" ? user.displayName : null;
  const parts = (displayName || "").trim().split(/\s+/).filter(Boolean);
  return {
    id: String(user.id ?? ""),
    email: typeof user.email === "string" ? user.email : null,
    displayName,
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" "),
    phone: typeof user.phone === "string" ? user.phone : null,
    profileImageUrl:
      typeof user.profileImageUrl === "string" ? user.profileImageUrl : null,
    role: typeof user.role === "string" ? user.role : null,
    isAdmin: user.isAdmin === true,
    githubUsername:
      typeof user.githubUsername === "string" ? user.githubUsername : null,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}
