/**
 * Perfil de usuário complexo — ordem do presidente 20/dez/2026
 * ("Quero um perfil de usuário muito mais complexo").
 *
 * Regras duras:
 * - White-label: a resposta nunca expõe fornecedor, PNR/referência de
 *   fornecedor, ids de pagamento nem comissão. Reserva aparece pelo
 *   código MT da agência.
 * - Pagamento: só metadado mascarado (brand/last4/validade). Número
 *   completo de cartão é recusado na entrada e nunca guardado.
 * - Sem SMTP, verificação de e-mail e recuperação de senha geram token
 *   (só o hash no banco) e ficam em fila honesta — a tela não promete
 *   envio que não aconteceu. Nada de cadastro→disparo.
 * - Textos finais da tela são do Marcos (fila); aqui só dados.
 */
import type { Express, Request, Response } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "./db";
import { bookings } from "@shared/schema";
import { customerProfiles, users } from "@shared/models/auth";
import { missingRegistrationFields, sanitizeRegistration } from "./services/registrationGate";
import { getRequestUserId } from "./services/accountAccess";
import { buildMiaClientMemory } from "./services/miaClientMemory";
import {
  BOOKING_DOCUMENT_TYPES,
  isDocumentTypeValidForCountry,
  normalizeIssuingCountry,
  type BookingDocumentType,
} from "@shared/documentTypes";

const MAX_ITEMS = 30;
const str = (v: unknown, max = 200): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const bool = (v: unknown): boolean => v === true;
const oneOf = (v: unknown, allowed: string[], fallback: string): string =>
  typeof v === "string" && allowed.includes(v) ? v : fallback;

function sanitizeDocuments(input: unknown) {
  if (!Array.isArray(input)) return null;
  const out = [];
  for (const raw of input.slice(0, MAX_ITEMS)) {
    if (!raw || typeof raw !== "object") continue;
    const d = raw as Record<string, unknown>;
    const issuingCountry = normalizeIssuingCountry(str(d.issuingCountry, 2).toUpperCase()) || "";
    const type = str(d.type, 30) as BookingDocumentType;
    if (!BOOKING_DOCUMENT_TYPES.includes(type)) continue;
    // Regra vigente: o pacote de documentos acompanha o país emissor
    // (nunca RG/CPF com emissor US, nunca State ID com emissor BR).
    if (issuingCountry && !isDocumentTypeValidForCountry(type, issuingCountry)) continue;
    out.push({
      id: str(d.id, 40) || crypto.randomUUID(),
      type,
      issuingCountry,
      number: str(d.number, 40),
      holderName: str(d.holderName, 120),
      expiryDate: str(d.expiryDate, 10),
    });
  }
  return out;
}

function sanitizeTravelers(input: unknown) {
  if (!Array.isArray(input)) return null;
  return input.slice(0, MAX_ITEMS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const t = raw as Record<string, unknown>;
    const firstName = str(t.firstName, 80);
    const lastName = str(t.lastName, 80);
    if (!firstName && !lastName) return [];
    return [{
      id: str(t.id, 40) || crypto.randomUUID(),
      firstName,
      lastName,
      relationship: oneOf(t.relationship, ["spouse", "child", "parent", "sibling", "friend", "other"], "other"),
      dateOfBirth: str(t.dateOfBirth, 10),
      documentType: str(t.documentType, 30),
      documentIssuingCountry: normalizeIssuingCountry(str(t.documentIssuingCountry, 2).toUpperCase()) || "",
      documentNumber: str(t.documentNumber, 40),
      documentExpiry: str(t.documentExpiry, 10),
    }];
  });
}

function sanitizeLoyalty(input: unknown) {
  if (!Array.isArray(input)) return null;
  return input.slice(0, MAX_ITEMS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const l = raw as Record<string, unknown>;
    const program = str(l.program, 80);
    const memberNumber = str(l.memberNumber, 40);
    if (!program || !memberNumber) return [];
    return [{ id: str(l.id, 40) || crypto.randomUUID(), program, memberNumber, holderName: str(l.holderName, 120) }];
  });
}

function sanitizePaymentMethods(input: unknown) {
  if (!Array.isArray(input)) return null;
  const out = [];
  for (const raw of input.slice(0, 10)) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    // Fail-closed: qualquer sequência longa de dígitos (número completo)
    // derruba o item inteiro — cartão cru nunca entra nem fica guardado.
    const joined = Object.values(p).map((v) => String(v ?? "")).join(" ");
    if (/\d[\d\s-]{11,}\d/.test(joined)) continue;
    const last4 = str(p.last4, 4);
    if (!/^\d{4}$/.test(last4)) continue;
    out.push({
      id: str(p.id, 40) || crypto.randomUUID(),
      brand: oneOf(p.brand, ["visa", "mastercard", "amex", "discover", "other"], "other"),
      last4,
      expMonth: str(p.expMonth, 2),
      expYear: str(p.expYear, 4),
      holderName: str(p.holderName, 120),
      isDefault: bool(p.isDefault),
    });
  }
  return out;
}

function sanitizePriceAlerts(input: unknown) {
  if (!Array.isArray(input)) return null;
  return input.slice(0, MAX_ITEMS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const a = raw as Record<string, unknown>;
    const origin = str(a.origin, 40);
    const destination = str(a.destination, 40);
    if (!origin || !destination) return [];
    const maxPrice = Number(a.maxPrice);
    return [{
      id: str(a.id, 40) || crypto.randomUUID(),
      origin,
      destination,
      departureDate: str(a.departureDate, 10),
      returnDate: str(a.returnDate, 10),
      maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.round(maxPrice) : null,
      active: a.active !== false,
    }];
  });
}

function sanitizePreferences(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const p = input as Record<string, unknown>;
  return {
    seat: oneOf(p.seat, ["window", "aisle", "middle", "no_preference"], "no_preference"),
    meal: oneOf(p.meal, ["standard", "vegetarian", "vegan", "kosher", "halal", "gluten_free", "diabetic", "child", "no_preference"], "no_preference"),
    cabin: oneOf(p.cabin, ["economy", "premium_economy", "business", "first"], "economy"),
    accessibility: str(p.accessibility, 300),
    language: oneOf(p.language, ["pt", "en", "es"], "pt"),
    currency: oneOf(p.currency, ["USD", "BRL", "EUR"], "USD"),
    homeAirport: str(p.homeAirport, 40),
    seniorMode: bool(p.seniorMode),
  };
}

function sanitizeNotifications(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const n = input as Record<string, unknown>;
  return {
    bookingUpdates: n.bookingUpdates !== false,
    priceAlerts: bool(n.priceAlerts),
    promotions: bool(n.promotions),
    channelEmail: n.channelEmail !== false,
    channelWhatsapp: bool(n.channelWhatsapp),
  };
}

function sanitizeConsents(input: unknown, previous: Record<string, unknown>) {
  if (!input || typeof input !== "object") return null;
  const c = input as Record<string, unknown>;
  const now = new Date().toISOString();
  const stamp = (key: string) =>
    bool(c[key]) !== bool(previous[key]) ? now : (typeof previous[`${key}At`] === "string" ? previous[`${key}At`] : null);
  return {
    terms: bool(c.terms),
    termsAt: stamp("terms"),
    privacy: bool(c.privacy),
    privacyAt: stamp("privacy"),
    marketing: bool(c.marketing),
    marketingAt: stamp("marketing"),
    dataSharing: bool(c.dataSharing),
    dataSharingAt: stamp("dataSharing"),
  };
}

async function ensureProfile(userId: string) {
  const [existing] = await db.select().from(customerProfiles)
    .where(eq(customerProfiles.userId, userId)).limit(1);
  if (existing) return existing;
  const [created] = await db.insert(customerProfiles)
    .values({ userId }).returning();
  return created;
}

function publicBookingSummary(b: typeof bookings.$inferSelect) {
  // White-label: código MT, destino, datas, status e total. Nunca
  // duffelBookingReference/PNR de fornecedor, intent ou comissão.
  return {
    referenceCode: b.referenceCode,
    destination: b.destination,
    departureDate: b.departureDate,
    returnDate: b.returnDate,
    status: b.status,
    ticketStatus: b.ticketStatus,
    totalPrice: b.totalPrice,
    currency: b.currency || "USD",
    createdAt: b.createdAt,
  };
}

async function createAccountToken(userId: string, purpose: "email_verification" | "password_reset") {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await db.execute(sql`
    INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at)
    VALUES (${userId}, ${purpose}, ${tokenHash}, NOW() + INTERVAL '24 hours')
  `);
  // Sem SMTP o token não sai daqui: fica em fila honesta para o envio
  // quando o e-mail da agência estiver ligado. Nunca logar o token.
  return { queued: true as const };
}

export function registerProfileComplexRoutes(app: Express) {
  const requireUser = (req: Request, res: Response): string | null => {
    const userId = getRequestUserId((req as any).user);
    if (!userId) res.status(401).json({ error: "Unauthorized" });
    return userId;
  };

  // Memória do cliente que a MIA busca, lê e exibe (presidente
  // 21/dez/2026 09:11): a memória já vive neste perfil — aqui só a
  // visão segura dela, só pra cliente logado (anônimo: 401, nada
  // lido nem exibido). Sem documento/cartão/endereço/nascimento.
  app.get("/api/mia/memory", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return res.status(404).json({ error: "User not found" });
      const profile = await ensureProfile(userId);
      res.json({ memory: buildMiaClientMemory(profile as any, user.displayName) });
    } catch (error) {
      console.error("Get MIA memory error:", error);
      res.status(500).json({ error: "Failed to get memory" });
    }
  });

  app.get("/api/profile/full", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return res.status(404).json({ error: "User not found" });
      const profile = await ensureProfile(userId);
      const userBookings = await db.select().from(bookings)
        .where(eq(bookings.userId, userId))
        .orderBy(desc(bookings.createdAt)).limit(50);
      const [firstName, ...rest] = (user.displayName || "").split(" ");
      res.json({
        account: {
          email: user.email,
          firstName: firstName || "",
          lastName: rest.join(" "),
          phone: user.phone,
          profileImageUrl: user.profileImageUrl,
          memberSince: user.createdAt,
          emailVerified: Boolean((user as any).emailVerified),
          hasPassword: Boolean(user.passwordHash),
        },
        address: {
          addressLine1: (profile as any).addressLine1 ?? null,
          addressLine2: (profile as any).addressLine2 ?? null,
          city: (profile as any).city ?? null,
          stateProvince: (profile as any).stateProvince ?? null,
          postalCode: (profile as any).postalCode ?? null,
          country: (profile as any).country ?? null,
        },
        registrationMissing: missingRegistrationFields({
          email: user.email, phone: user.phone,
          addressLine1: (profile as any).addressLine1, city: (profile as any).city,
          stateProvince: (profile as any).stateProvince,
          postalCode: (profile as any).postalCode, country: (profile as any).country,
        }),
        personal: {
          fullName: profile.fullName,
          dateOfBirth: profile.dateOfBirth,
          emergencyContactName: profile.emergencyContactName,
          emergencyContactPhone: profile.emergencyContactPhone,
          preferredDestinations: profile.preferredDestinations || [],
          accessibilityNeeds: profile.accessibilityNeeds,
        },
        documents: profile.documents || [],
        travelers: profile.savedPassengers || [],
        preferences: profile.travelPreferences || {},
        loyaltyPrograms: profile.loyaltyPrograms || [],
        paymentMethods: profile.paymentMethodsMasked || [],
        priceAlerts: profile.priceAlerts || [],
        notifications: profile.notificationPrefs || {},
        consents: profile.consents || {},
        bookings: userBookings.map(publicBookingSummary),
        bookingsCount: userBookings.length,
      });
    } catch (error) {
      console.error("Get full profile error:", error);
      res.status(500).json({ error: "Failed to get profile" });
    }
  });

  app.patch("/api/profile/full", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const profile = await ensureProfile(userId);
      const body = (req.body || {}) as Record<string, unknown>;
      const updates: Record<string, unknown> = { updatedAt: new Date() };

      if (body.personal && typeof body.personal === "object") {
        const p = body.personal as Record<string, unknown>;
        updates.fullName = str(p.fullName, 160) || null;
        updates.dateOfBirth = str(p.dateOfBirth, 10) || null;
        updates.emergencyContactName = str(p.emergencyContactName, 120) || null;
        updates.emergencyContactPhone = str(p.emergencyContactPhone, 40) || null;
        updates.accessibilityNeeds = str(p.accessibilityNeeds, 300) || null;
        updates.preferredDestinations = Array.isArray(p.preferredDestinations)
          ? p.preferredDestinations.slice(0, 20).map((d) => str(d, 60)).filter(Boolean)
          : [];
      }
      // Completar cadastro obrigatório (e-mail+telefone+endereço):
      // conta antiga incompleta completa aqui e destrava a compra.
      if (body.account && typeof body.account === "object") {
        const phone = sanitizeRegistration({ phone: (body.account as any).phone }).phone;
        if (phone) await db.update(users).set({ phone } as any).where(eq(users.id, userId));
      }
      if (body.address && typeof body.address === "object") {
        const a = body.address as Record<string, unknown>;
        updates.addressLine1 = str(a.addressLine1, 160) || null;
        updates.addressLine2 = str(a.addressLine2, 160) || null;
        updates.city = str(a.city, 100) || null;
        updates.stateProvince = str(a.stateProvince, 100) || null;
        updates.postalCode = str(a.postalCode, 20) || null;
        updates.country = str(a.country, 2).toUpperCase() || null;
      }
      const documents = sanitizeDocuments(body.documents);
      if (documents) updates.documents = documents;
      const travelers = sanitizeTravelers(body.travelers);
      if (travelers) updates.savedPassengers = travelers;
      const loyalty = sanitizeLoyalty(body.loyaltyPrograms);
      if (loyalty) updates.loyaltyPrograms = loyalty;
      const payments = sanitizePaymentMethods(body.paymentMethods);
      if (payments) updates.paymentMethodsMasked = payments;
      const alerts = sanitizePriceAlerts(body.priceAlerts);
      if (alerts) updates.priceAlerts = alerts;
      const preferences = sanitizePreferences(body.preferences);
      if (preferences) {
        updates.travelPreferences = preferences;
        updates.preferredLanguage = preferences.language;
        updates.preferredAirport = preferences.homeAirport || null;
        updates.seniorAssistantEnabled = preferences.seniorMode;
        updates.experienceMode = preferences.seniorMode ? "senior" : "standard";
      }
      const notifications = sanitizeNotifications(body.notifications);
      if (notifications) updates.notificationPrefs = notifications;
      const consents = sanitizeConsents(body.consents, (profile.consents || {}) as Record<string, unknown>);
      if (consents) updates.consents = consents;

      if (Object.keys(updates).length === 1) {
        return res.status(400).json({ error: "No valid fields to update" });
      }
      await db.update(customerProfiles).set(updates as any)
        .where(eq(customerProfiles.userId, userId));
      res.json({ success: true });
    } catch (error) {
      console.error("Update full profile error:", error);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });

  app.post("/api/profile/change-password", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const currentPassword = str(req.body?.currentPassword, 200);
      const newPassword = str(req.body?.newPassword, 200);
      if (newPassword.length < 8) {
        return res.status(400).json({ error: "password_too_short" });
      }
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user?.passwordHash) return res.status(400).json({ error: "no_password_set" });
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) return res.status(403).json({ error: "current_password_invalid" });
      const passwordHash = await bcrypt.hash(newPassword, 12);
      await db.update(users).set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, userId));
      res.json({ success: true });
    } catch (error) {
      console.error("Change password error:", error);
      res.status(500).json({ error: "Failed to change password" });
    }
  });

  app.post("/api/profile/request-email-verification", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return res.status(404).json({ error: "User not found" });
      if ((user as any).emailVerified) return res.json({ success: true, alreadyVerified: true });
      const { queued } = await createAccountToken(userId, "email_verification");
      // Honesto: sem SMTP, o pedido fica em fila — não afirmar envio.
      res.json({ success: true, queued, emailSent: false });
    } catch (error) {
      console.error("Email verification request error:", error);
      res.status(500).json({ error: "Failed to request verification" });
    }
  });

  // Esqueci a senha: resposta genérica sempre (sem enumerar contas).
  app.post("/api/profile/forgot-password", async (req, res) => {
    try {
      const email = str(req.body?.email, 200).toLowerCase();
      if (email) {
        const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (user?.passwordHash) await createAccountToken(user.id, "password_reset");
      }
      res.json({ success: true, queued: true, emailSent: false });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.json({ success: true, queued: true, emailSent: false });
    }
  });

  app.get("/api/profile/export", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return res.status(404).json({ error: "User not found" });
      const profile = await ensureProfile(userId);
      const userBookings = await db.select().from(bookings)
        .where(eq(bookings.userId, userId)).orderBy(desc(bookings.createdAt));
      const { passwordHash: _ph, stripeCustomerId: _sc, stripeSubscriptionId: _ss, ...safeUser } = user as any;
      res.setHeader("Content-Disposition", "attachment; filename=\"michels-travel-meus-dados.json\"");
      res.json({
        exportedAt: new Date().toISOString(),
        account: safeUser,
        profile,
        bookings: userBookings.map(publicBookingSummary),
      });
    } catch (error) {
      console.error("Export profile error:", error);
      res.status(500).json({ error: "Failed to export data" });
    }
  });

  // Privacidade/LGPD: apaga o perfil e anonimiza a conta. Reservas
  // permanecem como registro da agência sem vínculo pessoal (obrigação
  // fiscal/contábil), sem nome/e-mail/telefone do cliente.
  app.post("/api/profile/delete-account", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const password = str(req.body?.password, 200);
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return res.status(404).json({ error: "User not found" });
      if (user.passwordHash) {
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return res.status(403).json({ error: "current_password_invalid" });
      }
      await db.delete(customerProfiles).where(eq(customerProfiles.userId, userId));
      await db.execute(sql`DELETE FROM account_tokens WHERE user_id = ${userId}`);
      await db.update(bookings)
        .set({ userId: null, contactEmail: "deleted@michelstravel.com", contactPhone: null })
        .where(eq(bookings.userId, userId));
      await db.update(users).set({
        email: `deleted-${userId}@michelstravel.com`,
        displayName: null,
        phone: null,
        profileImageUrl: null,
        passwordHash: null,
        updatedAt: new Date(),
      }).where(eq(users.id, userId));
      (req as any).logout?.(() => {});
      res.json({ success: true });
    } catch (error) {
      console.error("Delete account error:", error);
      res.status(500).json({ error: "Failed to delete account" });
    }
  });

  // Sessões: encerrar as outras sessões da conta (mantém a atual).
  app.post("/api/profile/sign-out-others", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const currentSid = (req as any).sessionID || "";
      const result: any = await db.execute(sql`
        DELETE FROM sessions
        WHERE sid <> ${currentSid}
          AND (sess::text LIKE ${"%" + userId + "%"})
      `);
      res.json({ success: true, removed: result?.rowCount ?? null });
    } catch (error) {
      console.error("Sign out others error:", error);
      res.status(500).json({ error: "Failed to sign out other sessions" });
    }
  });
}
