/* Gate jurídico por requisição (lote "conserta tudo", 27/dez/2026):
 * TODA rota de compra/prebook/book passa por aqui ANTES de chamar o
 * provedor. A residência válida é a do perfil cadastrado no servidor
 * (customer_profiles.country/stateProvince); o declarado no corpo é
 * cruzado com ela — divergência/ausência em live é fail-closed.
 * Modo teste mantém só a tolerância histórica de ausência (sem
 * cobrança real); estado bloqueado barra em qualquer modo. */
import { eq } from "drizzle-orm";
import { db } from "../db";
import { storage } from "../storage";
import { customerProfiles } from "@shared/models/auth";
import { getRequestUserId } from "./accountAccess";
import {
  resolveSellerResidence, SELLER_BLOCKED_COPY, SELLER_RESIDENCE_COPY,
  type ResidenceInput, type SellerResidenceResult,
} from "./sellerOfTravelGate";

export function declaredResidenceFromBody(body: any): ResidenceInput {
  const b = body && typeof body === "object" ? body : {};
  return {
    country: b.residenceCountry ?? b.customerCountry ?? b.passengerDetails?.residenceCountry,
    state: b.residenceState ?? b.passengerDetails?.residenceState,
  };
}

/**
 * Modo efetivo do gate jurídico: cobrança real só existe com site E
 * provedor em produção. A precedência antiga (produção-vence-teste:
 * providerLive forçava live) tornava o sandbox inalcançável — site
 * virado p/ produção com provedor ainda em teste barrava a
 * homologação como se cobrasse real. Site em teste + provedor em
 * produção não vende (gate de modo fixo nas rotas), então aqui segue
 * teste; provedor em teste nunca cobra real, segue teste também.
 */
export function effectiveSellerTestMode(siteTestMode: boolean, providerLive?: boolean): boolean {
  return siteTestMode || providerLive === false;
}

/**
 * Devolve a resolução quando permitido; quando barrado, já responde
 * 403 e devolve null (o chamador só faz `if (!seller) return;`).
 */
export async function enforceSellerGate(
  req: any,
  res: any,
  opts: { declared?: ResidenceInput; testMode?: boolean; providerLive?: boolean } = {},
): Promise<SellerResidenceResult | null> {
  let profile: ResidenceInput = {};
  const userId = getRequestUserId(req.user);
  if (userId) {
    const [row] = await db.select().from(customerProfiles)
      .where(eq(customerProfiles.userId, userId)).limit(1);
    profile = { country: (row as any)?.country, state: (row as any)?.stateProvince };
  }
  let testMode = opts.testMode;
  if (testMode === undefined) {
    const settings = await storage.getSiteSettings().catch(() => null);
    testMode = settings?.testMode ?? true;
  }
  testMode = effectiveSellerTestMode(testMode, opts.providerLive);

  const result = resolveSellerResidence({
    profile,
    declared: opts.declared ?? declaredResidenceFromBody(req.body),
    testMode,
  });
  if (result.allowed) return result;

  const lang = ["pt", "en", "es"].includes(req.body?.language) ? req.body.language : "pt";
  const blockedState = /^seller_(registration_pending|coverage_unconfirmed)_/.test(result.reason);
  const copy = blockedState ? SELLER_BLOCKED_COPY : SELLER_RESIDENCE_COPY;
  res.status(403).json({ error: copy[lang as "pt" | "en" | "es"], code: result.reason });
  return null;
}

/** Middleware p/ rotas cuja handler não recebe req (ex.: staysHandler). */
export function sellerPurchaseGate() {
  return async (req: any, res: any, next: any) => {
    try {
      const seller = await enforceSellerGate(req, res);
      if (!seller) return;
      req.sellerResidence = seller;
      return next();
    } catch {
      // Fail-closed: erro ao verificar nunca libera compra.
      return res.status(503).json({
        error: SELLER_RESIDENCE_COPY.pt, code: "seller_gate_unavailable",
      });
    }
  };
}
