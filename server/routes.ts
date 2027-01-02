import { webhookRouter } from './controllers/webhookController';
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import { storage } from './storage';
import { stripeService } from './stripeService';
import { getUncachableStripeClient } from './stripeClient';
import { db } from "./db";
import { flightSearches, bookings, siteSettings, conversations, messages, seniorAlerts, insertFeaturedDealSchema, insertSiteSettingsSchema, insertCustomerSchema, type FlightSearchParams, type FlightSearch } from "@shared/schema";
import { customerProfiles, users } from "@shared/models/auth";
import { isDocumentTypeValidForCountry } from "@shared/documentTypes";
import { buildDealFareBasis } from "@shared/dealManifest";
import { desc, eq, and, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { nanoid } from "nanoid";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.SESSION_SECRET!;
const JWT_EXPIRY = "12h";

function generateReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `MT-${code}`;
}
import { searchFlights, searchFlightOffers, getFlight, searchPlaces, getAirlines, getAirports, getAircraft, initializeReferenceData, isTestMode, activeTokenIsTest, hasLiveToken, hasTestToken, setTestModeCache, clearReferenceDataCache, loadTestModeSetting, ensureTestModeLoaded, refreshOffer, catalogAvailableOffers } from "./services/duffel";
import { sendBookingConfirmationEmail, sendChatEscalationEmail, sendPlainEmail, maybeSendIssuedConfirmation } from "./services/emailService";
import { bnplAllowed } from "./services/legalCompliance";
import {
  buildAgentLookupSummary,
  buildAgentSearchSummary,
  buildBookingNotFoundMessage,
  buildSearchErrorMessage,
  normalizeChatLanguage,
  parseAgentFallbackRequest,
} from "./services/chatbotFallback";
import {
  buildServiceAiFallback,
  buildServiceAiHistory,
  createServiceAiCompletionWithFallback,
  createServiceAiSession,
  createServiceAiStreamingCompletionWithFallback,
  getServiceAiClient,
  getServiceAiStatus,
  SERVICE_AI_AGENT_TOOLS,
} from "./services/serviceAi";
import { buildMichelSystemPrompt, buildSeniorSystemPrompt } from "./services/michelPersona";
import { buildOwnerDeskSnapshot } from "./services/ownerDesk";
import { MIA_GUARDRAILS, miaBancoVivoReply, miaEngineStatus, miaGuardInventedPriceOutput, miaGuardProductRefusalOutput, miaKnowledgeContext, miaRateLimitOk } from "./services/miaEngine";
import { miaSemanticTurn, type MiaTripState } from "./services/miaSemantic";
import { miaFase2Status, miaMemorySave, miaMemoryForget, miaDispatchEligible } from "./services/miaFase2";
import { MIA_KB_ENTRIES } from "./services/miaKnowledge";
import { buildRedactedDocumentPayload } from "./services/passengerPrivacy";
import { getRequestUserId, hasBookingAccess, publicBooking } from "./services/accountAccess";
import { registerProfileComplexRoutes } from "./profileComplexRoutes";
import { registerNuiteePublicRoutes } from "./nuiteePublicRoutes";
import { buildMiaClientMemory, miaMemoryContext } from "./services/miaClientMemory";
import { verifyAdminPassword } from "./services/adminAuth";
import { requireCompleteRegistration } from "./services/registrationGate";
import { isPreviewEnvironment } from "@shared/appEnv";

// Gate estrutural de compra (ordem presidente 20/dez/2026 21:00 EST):
// só compra/emite quem tem login com e-mail + telefone + endereço
// cadastrados — inclusive Sênior. Fail-closed no servidor.
const purchaseGate = requireCompleteRegistration(async (req: any) => {
  const userId = getRequestUserId(req.user);
  if (!userId) return null;
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [profile] = await db.select().from(customerProfiles)
    .where(eq(customerProfiles.userId, userId)).limit(1);
  return {
    email: user.email, phone: user.phone,
    addressLine1: (profile as any)?.addressLine1, city: (profile as any)?.city,
    stateProvince: (profile as any)?.stateProvince,
    postalCode: (profile as any)?.postalCode, country: (profile as any)?.country,
  };
});
import { enforceSellerGate, sellerPurchaseGate, declaredResidenceFromBody } from "./services/sellerGateRequest";
import { getBalancedDeals, runDealsAutomation, isDealsAutomationRunning } from "./services/deals-automation";

function parseIdRouteParam(value: string | string[] | undefined): string {
  const normalizedValue = Array.isArray(value) ? value[0] : value;
  return normalizedValue ?? "";
}

async function getCommissionRate(): Promise<number> {
  const settings = await storage.getSiteSettings();
  return settings?.commissionPercentage ? parseFloat(settings.commissionPercentage) / 100 : 0.085;
}

function applyMarkupToFlight(flight: any, rate: number): any {
  const markedUpPrice = parseFloat((flight.price * (1 + rate)).toFixed(2));
  const { baseAmount, taxAmount, provider, providerOfferId, ...rest } = flight; // white-label
  return { ...rest, price: markedUpPrice };
}

function applyMarkupToFlights(flights: any[], rate: number): any[] {
  return flights.map(f => applyMarkupToFlight(f, rate));
}

function isAdminRequest(req: Request): boolean {
  if ((req.session as any)?.isAdmin) return true;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      const decoded = jwt.verify(authHeader.substring(7), JWT_SECRET) as { role: string };
      if (decoded.role === "admin") return true;
    } catch {}
  }
  return false;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (isAdminRequest(req)) return next();
  return res.status(401).json({ error: "Admin authentication required" });
}

/** Detalhe interno de status: só admin autenticado ou ambiente preview
 * de verdade — APP_ENV=preview (resolvido fail-closed no Worker) E host
 * na allowlist de preview. Host sozinho não basta (header forjável) e
 * flag em produção/outro host não vira preview; produção pública recebe
 * payload mínimo (auditoria 15/dez/2026, exigência do Léo 30/dez/2026). */
function canSeeInternalDetail(req: Request): boolean {
  if (isAdminRequest(req)) return true;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0];
  return isPreviewEnvironment(process.env.APP_ENV, host);
}

/**
 * P0 conta/minhas viagens (2026-12-12): acesso a reserva é fail-closed —
 * admin, dono da sessão ou prova referência+e-mail (corpo ou query).
 * Reserva de hóspede (userId nulo) não é pública. O padrão antigo
 * `if (booking.userId && ...)` invertia isso: dono logado era negado
 * (sessão nem chegava em /api/bookings) e qualquer um mexia na
 * reserva de hóspede.
 */
function bookingAccessAllowed(
  req: Request,
  booking: { userId?: string | null; referenceCode?: string | null; contactEmail?: string | null },
): boolean {
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  return hasBookingAccess({
    userId: getRequestUserId((req as any).user),
    isAdmin: isAdminRequest(req),
    booking,
    proof: { ...req.query, ...body },
  });
}



/**
 * Register all application routes
 *
 * NOTE: The webhook route should be registered in index.ts BEFORE express.json()
 * This function registers the other Stripe routes and API routes that need parsed JSON
 */
export function registerRoutes(app: Express) {
  // P1/P3/P5/P6/P7 Nuitee atrás do interruptor (presidente 21/dez 23:07)
  registerNuiteePublicRoutes(app, purchaseGate, generateReferenceCode);
  // Automação de ofertas: DESLIGADA por padrão (gate 22/dez/2026).
  // Só com DEALS_AUTOMATION_ENABLED=true o ciclo de 6h existe, e
  // mesmo assim sob trava de escritor único + lote auditável
  // (server/services/deals-automation.ts). Sem o gate, a vitrine
  // não tem escrita automática nenhuma.
  import('./services/deals-automation').then(mod => {
    if (!mod.isDealsAutomationEnabled()) {
      console.log('[DEALS] Automação desligada (gate DEALS_AUTOMATION_ENABLED).');
      return;
    }
    mod.runDealsAutomation().catch(console.error);
    setInterval(() => {
      mod.runDealsAutomation().catch(console.error);
    }, 1000 * 60 * 60 * 6);
  });

  app.get('/atendimento', (_req, res) => {
    res.redirect(301, '/admin/live-chat');
  });

  app.get('/api/public/settings', async (_req, res) => {
    // Degrada para os padrões quando o banco está fora (ex.: banco do
    // preview sem as tabelas-base) em vez de 500 — o front já trata
    // heroTitle/heroSubtitle nulos como "usar padrão".
    let settings;
    try {
      settings = await storage.getSiteSettings();
    } catch (error) {
      console.error('[public/settings] getSiteSettings failed, using defaults:', error);
    }
    res.json({
      siteName: settings?.siteName && !/skyscanner/i.test(settings.siteName) ? settings.siteName : "Michel's Travel",
      heroTitle: settings?.heroTitle || null,
      heroSubtitle: settings?.heroSubtitle || null,
    });
  });


  // Ingressos Universal: base própria alimentada por recotação TAAP.
  app.get('/api/universal/tickets', async (_req, res) => {
    const { getUniversalTickets } = await import('./services/universalTickets');
    res.json(await getUniversalTickets());
  });

  // === CRUISE REQUESTS (formulário de busca de cruzeiro, 17/dez/2026) ===
  // Fila assistida: cliente pede, Muse busca pessoalmente no CB Agent
  // Tools (bastidor, white-label) e retorna cotação datada em tiers;
  // fechamento/pagamento do presidente. Resposta só confirma + protocolo.
  const cruiseRequestSchema = z.object({
    region: z.enum(["caribe", "mediterraneo", "europa-norte", "america-do-sul", "alaska", "outra"]),
    departurePort: z.string().max(80).optional().default(""),
    month: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")),
    exactDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
    nights: z.string().max(3).optional().default(""),
    adults: z.number().int().min(1).max(20),
    childrenAges: z.array(z.number().int().min(0).max(17)).max(10).default([]),
    cabin: z.enum(["interna", "externa", "varanda", "suite", "qualquer", ""]).default(""),
    budget: z.enum(["ate-1000", "1000-2000", "2000-3500", "3500-mais", "aberto", ""]).default(""),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().max(30).optional().default(""),
    notes: z.string().max(1000).optional().default(""),
    language: z.string().max(5).optional().default("pt"),
    source: z.string().max(40).optional().default("site-cruzeiros"),
  });

  app.post('/api/cruise-requests', async (req, res) => {
    const parsed = cruiseRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Dados inválidos" });
    }
    const data = parsed.data;
    if (!data.month && !data.exactDate) {
      return res.status(400).json({ error: "Informe o mês ou a data da viagem" });
    }
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const protocol = `MT-CRZ-${code}`;
    let record;
    try {
      record = await storage.createCruiseRequest({ protocol, status: "queued", ...data });
    } catch (err) {
      console.error("[CRUISE-REQUEST] persist failed", err);
      return res.status(500).json({ error: "Falha ao registrar o pedido" });
    }
    // E-mail de confirmação (sem preço) + aviso interno. Falha de e-mail
    // não invalida o pedido já persistido.
    try {
      await sendPlainEmail({
        to: data.email,
        subject: `Michel's Travel — pedido de cruzeiro recebido (${protocol})`,
        text: `Olá, ${data.name}! Recebemos seu pedido de cruzeiro (protocolo ${protocol}). Nossa equipe vai buscar as melhores opções e enviar a cotação com preços verificados e data de validade. Nenhum preço é prometido antes dessa verificação. Dúvidas: contato@michelstravel.com ou WhatsApp (862) 350-1161.`,
      });
      await sendPlainEmail({
        to: "contato@michelstravel.com",
        subject: `[FILA CRUZEIRO] ${protocol} — ${data.region} — ${data.name}`,
        text: JSON.stringify(record, null, 2),
      });
    } catch (err) {
      console.warn("[CRUISE-REQUEST] email failed (pedido persistido)", err);
    }
    return res.status(201).json({ protocol, status: "queued" });
  });

  app.get('/api/admin/cruise-requests', requireAdmin, async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const items = await storage.listCruiseRequests(status);
    return res.json({ items });
  });

  // === FLIGHT ROUTES ===

  // Search Places (Autocomplete)
  app.get('/api/places/search', async (req, res) => {
    try {
        await ensureTestModeLoaded();
        const { query } = req.query;
        if (!query || typeof query !== 'string' || !query.trim()) {
            return res.status(400).json({
              status: "invalid_query",
              places: [],
              liveMode: !isTestMode(),
              code: "empty_query",
              field: "query",
              message: "Query parameter is required.",
            });
        }
        const result = await searchPlaces(query);
        if (result.status === "invalid_query") {
            return res.status(400).json(result);
        }
        if (result.status === "provider_error") {
            return res.status(result.retryable ? 503 : 502).json(result);
        }
        return res.status(200).json(result);
    } catch (error) {
        console.error('Places search error:', error);
        return res.status(502).json({
          status: "provider_error",
          places: [],
          liveMode: !isTestMode(),
          code: "network_error",
          retryable: true,
          message: "Failed to search places.",
        });
    }
  });
  // Search Flights
  app.get('/api/flights/search', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      // Interruptor do presidente: Duffel desligada/sem chave não vende (fail-closed).
      const { gateForProvider } = await import('./services/providerRegistry');
      const duffelGate = await gateForProvider('duffel');
      const nuiteeGate = await gateForProvider('nuitee');
      // Modo teste fixo (ordem presidente 30/dez/2026): sandbox primeiro,
      // ponta a ponta em teste; só depois produção. Site em teste NUNCA
      // busca oferta de produção (nem mascara teste com voo real), e o
      // modo fica fixado no snapshot busca→seleção→prebook. Sem fallback
      // automático entre provedores: falha é erro honesto.
      const siteTestMode = isTestMode();
      const duffelUsable = duffelGate.canSell && (!siteTestMode || duffelGate.mode === 'test');
      const nuiteeUsable = nuiteeGate.canSell && (!siteTestMode || nuiteeGate.mode === 'test');
      // Nuitee é a rota principal de voos (presidente 30/dez 22:46 EST):
      // Duffel teste não pode vencer e esconder a Nuitee. Duffel só entra
      // se a Nuitee não estiver utilizável; falha da Nuitee é erro honesto,
      // sem fallback silencioso para oferta de teste.
      if (nuiteeUsable) {
        if (!process.env.NUITEE_EUR_USD_RATE) {
          return res.status(503).json({ status: "provider_error", offers: [], offerRequestId: null, liveMode: false, testMode: nuiteeGate.mode === 'test', code: "missing_fx_rate", retryable: false, message: "Flight provider unavailable." });
        }
        const q: any = req.query;
        const { nuiteeFlightRates, buildNuiteeFlightRatesBody } = await import('./services/nuitee');
        const { normalizeNuiteeFlights } = await import('./services/nuiteeNormalize');
        // Itinerário em legs[] (schema oficial); multi-city vem em q.legs.
        let legs: Array<{ origin: string; destination: string; date: string }> = [];
        if (q.tripType === 'multi-city' && q.legs) { try { legs = JSON.parse(q.legs); } catch { legs = []; } }
        else if (q.origin && q.destination && q.date) {
          legs = [{ origin: String(q.origin).toUpperCase(), destination: String(q.destination).toUpperCase(), date: String(q.date) }];
          if (q.returnDate) legs.push({ origin: String(q.destination).toUpperCase(), destination: String(q.origin).toUpperCase(), date: String(q.returnDate) });
        }
        const adults = Number(q.adults || q.passengers || 1);
        const children = Number(q.children || 0); const infants = Number(q.infants || 0);
        // Contagem sem idade não passa: childAges/infantAges (JSON ou
        // lista) obrigatórias p/ criança/bebê, validadas no builder.
        const { parseAgesParam, validSearchAges, isInternationalRoute } = await import('./services/flightCheckout');
        const childAges = parseAgesParam(q.childAges); const infantAges = parseAgesParam(q.infantAges);
        if (!childAges || !infantAges || !validSearchAges(childAges, infantAges, children, infants)) {
          return res.status(400).json({ status: "invalid_query", offers: [], offerRequestId: null, liveMode: false, testMode: nuiteeGate.mode === 'test', code: "passenger_ages_required", field: "childAges", retryable: false, message: "Child and infant ages are required." });
        }
        const input = { legs, adults, children, infants, childAges, infantAges, cabinClass: q.cabinClass, currency: "USD" };
        if (!buildNuiteeFlightRatesBody(input)) {
          return res.status(400).json({ status: "invalid_query", offers: [], offerRequestId: null, liveMode: false, testMode: nuiteeGate.mode === 'test', code: "invalid_query", retryable: false, message: "Invalid flight search." });
        }
        const pax = adults + children + infants;
        const r = await nuiteeFlightRates(input);
        if (r.status !== 'ok') return res.status(r.retryable ? 503 : 502).json({ status: "provider_error", offers: [], offerRequestId: null, liveMode: false, testMode: nuiteeGate.mode === 'test', code: r.code, retryable: r.retryable, message: "Flight provider unavailable." });
        // Escopo real da rota (país origem/destino de cada trecho):
        // doméstico (EWR→MCO) taxa US$40 teto 4/reserva; internacional
        // US$75/passageiro — fórmula existente em embeddedPriceUsd.
        // O mesmo escopo vai p/ o preço da busca e p/ o snapshot
        // (prebook reconfere com ele, nunca troca no meio).
        const international = isInternationalRoute(legs);
        const all = await normalizeNuiteeFlights(r.data, { origin: legs[0].origin, destination: legs[0].destination, passengers: pax, international, legs });
        // Snapshot da oferta exata + modo: seleção/prebook usam isto,
        // nunca uma oferta substituta nem outro modo.
        const { rememberDirectFlightOffers } = await import('./services/flightCheckout');
        rememberDirectFlightOffers(all, { mode: r.mode, adults, children, infants, childAges, infantAges, international });
        // Paginação local (servidor não pagina): página sai do conjunto já
        // carregado/cacheado, sem nova chamada ao fornecedor por página.
        // Sem pageSize = página padrão de 50 (nunca 1: Math.max(1, 0)
        // devolvia 1 de 741 na prova 30/dez). Inválido/≤0 também cai
        // no padrão; teto 50 por página, total honesto em totalLoaded.
        const requestedPageSize = Number(q.pageSize);
        const pageSize = Number.isFinite(requestedPageSize) && requestedPageSize > 0
          ? Math.min(50, Math.floor(requestedPageSize)) : 50;
        const page = Math.max(1, Math.floor(Number(q.page)) || 1);
        const offers = all.slice((page - 1) * pageSize, page * pageSize);
        return res.status(200).json({ status: offers.length ? "ok" : "no_offers", offers, offerRequestId: null, liveMode: r.mode === 'production', testMode: r.mode === 'test', pagination: { page, pageSize, totalLoaded: all.length, hasMore: page * pageSize < all.length } });
      }
      if (!duffelUsable) {
        return res.status(503).json({ status: "provider_error", offers: [], offerRequestId: null, liveMode: false, testMode: true, code: duffelGate.reason, retryable: false, message: "Flight provider unavailable." });
      }
      const { origin, destination, date, passengers, cabinClass, returnDate, adults, children, infants, tripType, legs } = req.query;

      const { parseAgesParam } = await import('./services/flightCheckout');
      const searchParams: FlightSearchParams = {
        origin: origin as string,
        destination: destination as string,
        date: date as string,
        returnDate: returnDate as string | undefined,
        passengers: passengers as string,
        adults: adults as string,
        children: children as string,
        infants: infants as string,
        // Idades obrigatórias p/ criança/bebê (validadas no serviço);
        // parse inválido vira undefined e a validação recusa.
        childAges: parseAgesParam(req.query.childAges) ?? undefined,
        infantAges: parseAgesParam(req.query.infantAges) ?? undefined,
        cabinClass: cabinClass as string,
        tripType: tripType as string | undefined,
        nonStop: (req.query.nonStop === 'true') ? true : undefined,
      };

      if (tripType === 'multi-city' && legs) {
        try {
          searchParams.legs = JSON.parse(legs as string);
        } catch (e) {
          console.error('Failed to parse multi-city legs:', e);
        }
      }

      // Call Duffel Service with typed result envelope
      const searchResult = await searchFlights(searchParams);
      if (searchResult.status === "invalid_query") {
        return res.status(400).json(searchResult);
      }
      if (searchResult.status === "provider_error") {
        return res.status(searchResult.retryable ? 503 : 502).json(searchResult);
      }
      const flights: any[] = searchResult.offers;

      // Log search for SEO/Analytics
      if (origin && destination && date) {
        storage.createFlightSearch({
          origin: origin as string,
          destination: destination as string,
          departureDate: date as string,
          passengers: passengers ? parseInt(passengers as string) : 1,
          cabinClass: (cabinClass as string) || 'economy'
        }).catch(err => console.warn("createFlightSearch failed (ignored):", err));
      }

      let responseFlights = flights;
      try {
        responseFlights = await catalogAvailableOffers(responseFlights, { limit: 50 });
        const rate = await getCommissionRate();
        responseFlights = applyMarkupToFlights(responseFlights, rate);
      } catch (err) {
        console.warn("applyMarkup failed, returning raw flights:", err);
      }

      return res.status(200).json({
        status: responseFlights.length > 0 ? "ok" : "no_offers",
        offers: responseFlights,
        offerRequestId: searchResult.offerRequestId,
        liveMode: searchResult.liveMode,
        testMode: !searchResult.liveMode,
      });
    } catch (error) {
      console.error('Flight search error:', error);
      return res.status(502).json({
        status: "provider_error",
        offers: [],
        offerRequestId: null,
        liveMode: !isTestMode(),
        code: "network_error",
        retryable: true,
        message: "Unexpected error while searching flights.",
      });
    }
  });

  // Popular Flights (MUST be before :id route)
  app.get('/api/flights/popular', async (req, res) => {
    try {
      const popular = await storage.getPopularDestinations();
      // If no history, return some defaults
      if (popular.length === 0) {
        return res.json([
          { origin: 'EWR', destination: 'LHR', searchCount: 120 },
          { origin: 'JFK', destination: 'CDG', searchCount: 95 },
          { origin: 'EWR', destination: 'MCO', searchCount: 80 },
          { origin: 'PHL', destination: 'MIA', searchCount: 65 }
        ]);
      }
      res.json(popular);
    } catch (error) {
      console.error('Popular flights error:', error);
      res.status(500).json({ error: 'Failed to fetch popular flights' });
    }
  });

  // Get Flight Details (MUST be after /popular to avoid matching "popular" as :id)
  app.get('/api/flights/:id', async (req, res) => {
    try {
        await ensureTestModeLoaded();
        // Oferta direta: devolve EXATAMENTE a escolhida (snapshot da
        // busca). Expirou/sem snapshot = 404 honesto, nunca substituta.
        if (String(req.params.id).startsWith('offer:')) {
            const { getDirectFlightSnapshot } = await import('./services/flightCheckout');
            const snap = await getDirectFlightSnapshot(String(req.params.id));
            if (!snap) return res.status(404).json({ error: "Flight offer expired. Please search again.", code: "offer_expired" });
            return res.json(snap.offer);
        }
        const flight = await getFlight(req.params.id);
        if (!flight) {
            return res.status(404).json({ error: "Flight not found" });
        }
        const rate = await getCommissionRate();
        res.json(applyMarkupToFlight(flight, rate));
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch flight details" });
    }
  });

  app.get('/api/flights/:id/refresh', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      if (String(req.params.id).startsWith('offer:')) {
        const { getDirectFlightSnapshot } = await import('./services/flightCheckout');
        const snap = await getDirectFlightSnapshot(String(req.params.id));
        // Preço final é reconferido no prebook (verify upstream);
        // aqui só validade do snapshot, sem chamada externa nova.
        return res.json(snap ? { valid: true, price: snap.displayedTotalUsd, currency: "USD" } : { valid: false, code: "offer_expired" });
      }
      const result = await refreshOffer(req.params.id);
      if (result.valid && result.price) {
        const rate = await getCommissionRate();
        result.price = parseFloat((result.price * (1 + rate)).toFixed(2));
      }
      res.json(result);
    } catch (error) {
      console.error("Offer refresh error:", error);
      res.json({ valid: false });
    }
  });

  // === REFERENCE DATA ROUTES ===

  app.get('/api/airlines', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      const airlines = await getAirlines();
      const { search, limit } = req.query;
      let filtered = airlines;
      
      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        filtered = airlines.filter(a => 
          a.name.toLowerCase().includes(q) || 
          (a.iataCode && a.iataCode.toLowerCase().includes(q))
        );
      }
      
      const maxResults = limit ? parseInt(limit as string) : 100;
      res.json(filtered.slice(0, maxResults));
    } catch (error) {
      console.error('Airlines fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch airlines' });
    }
  });

  app.get('/api/airports', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      const airports = await getAirports();
      const { search, limit, featured } = req.query;
      let filtered = airports;
      
      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        filtered = airports.filter(a => 
          a.name.toLowerCase().includes(q) || 
          (a.iataCode && a.iataCode.toLowerCase().includes(q)) ||
          (a.cityName && a.cityName.toLowerCase().includes(q))
        );
      }
      
      if (featured === 'true') {
        const featuredCodes = ['JFK', 'LAX', 'LHR', 'CDG', 'GRU', 'MIA', 'MCO', 'EWR', 'ORD', 'SFO', 'NRT', 'DXB', 'FCO', 'BCN', 'LIS', 'CUN'];
        filtered = airports.filter(a => a.iataCode && featuredCodes.includes(a.iataCode));
      }
      
      const maxResults = limit ? parseInt(limit as string) : 100;
      res.json(filtered.slice(0, maxResults));
    } catch (error) {
      console.error('Airports fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch airports' });
    }
  });

  let flightBoardCache: { data: any[]; timestamp: number; date: string } = { data: [], timestamp: 0, date: "" };
  const FLIGHT_BOARD_CACHE_TTL = 15 * 60 * 1000;
  let flightBoardFetching = false;

  app.get('/api/flight-board', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      const date = (req.query.date as string) || (() => {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        return d.toISOString().split("T")[0];
      })();

      if (flightBoardCache.date === date && Date.now() - flightBoardCache.timestamp < FLIGHT_BOARD_CACHE_TTL && flightBoardCache.data.length > 0) {
        return res.json(flightBoardCache.data);
      }

      if (flightBoardFetching) {
        // Fail-closed (vigia 21/dez/2026 08:03): cache sem frescor
        // (36h) nunca volta como preço — sem base datada, sem preço.
        const fresh = Date.now() - flightBoardCache.timestamp < 36 * 60 * 60 * 1000;
        return res.json(fresh ? flightBoardCache.data : []);
      }

      flightBoardFetching = true;

      const routes = [
        { origin: "JFK", destination: "LHR" },
        { origin: "EWR", destination: "LIS" },
        { origin: "MIA", destination: "GRU" },
        { origin: "LAX", destination: "NRT" },
        { origin: "JFK", destination: "CDG" },
        { origin: "EWR", destination: "FCO" },
        { origin: "MIA", destination: "CUN" },
        { origin: "JFK", destination: "BCN" },
      ];

      const results: any[] = [];
      const markupRate = await getCommissionRate();

      const searchPromises = routes.map(async (route) => {
        try {
          const offers = await searchFlightOffers({
            origin: route.origin,
            destination: route.destination,
            date: date,
            passengers: "1",
            adults: "1",
            children: "0",
            infants: "0",
            cabinClass: "economy",
          });

          const catalogedOffers = await catalogAvailableOffers(offers, { limit: 4 });

          if (catalogedOffers.length > 0) {
            const sorted = catalogedOffers.sort((a, b) => a.price - b.price);
            const cheapest = sorted[0];
            results.push({
              id: cheapest.id,
              airline: cheapest.airline,
              logoUrl: cheapest.logoUrl,
              flightNumber: cheapest.flightNumber,
              origin: cheapest.originCode || route.origin,
              originCity: cheapest.originCity || route.origin,
              destination: cheapest.destinationCode || route.destination,
              destinationCity: cheapest.destinationCity || route.destination,
              departureTime: cheapest.departureTime,
              arrivalTime: cheapest.arrivalTime,
              duration: cheapest.duration,
              price: parseFloat((cheapest.price * (1 + markupRate)).toFixed(2)),
              currency: cheapest.currency,
              stops: cheapest.stops,
              cabinClass: cheapest.cabinClass || "economy",
            });

            if (sorted.length > 1 && sorted[1].airline !== sorted[0].airline) {
              const alt = sorted[1];
              results.push({
                id: alt.id,
                airline: alt.airline,
                logoUrl: alt.logoUrl,
                flightNumber: alt.flightNumber,
                origin: alt.originCode || route.origin,
                originCity: alt.originCity || route.origin,
                destination: alt.destinationCode || route.destination,
                destinationCity: alt.destinationCity || route.destination,
                departureTime: alt.departureTime,
                arrivalTime: alt.arrivalTime,
                duration: alt.duration,
                price: parseFloat((alt.price * (1 + markupRate)).toFixed(2)),
                currency: alt.currency,
                stops: alt.stops,
                cabinClass: alt.cabinClass || "economy",
              });
            }
          }
        } catch (e) {
          // Skip failed routes silently
        }
      });

      await Promise.allSettled(searchPromises);

      results.sort((a, b) => a.price - b.price);

      // Base datada obrigatória (vigia 21/dez/2026 08:03): todo
      // preço do quadro carrega quando foi verificado e a data de
      // partida cotada — preço sem data nunca aparece no cliente.
      const verifiedAt = new Date().toISOString();
      results.forEach((r) => { r.verifiedAt = verifiedAt; r.departureDate = date; });

      flightBoardCache = { data: results, timestamp: Date.now(), date };
      flightBoardFetching = false;

      res.json(results);
    } catch (error) {
      flightBoardFetching = false;
      console.error("Flight board error:", error);
      res.status(500).json({ error: "Failed to fetch flight board data" });
    }
  });

  // Rodada 9 (higiene): fonte única de câmbio/clima com cache em
  // memória — a taxa Frankfurter é buscada UMA vez e reutilizada por
  // Home e Toolbox (10 min p/ câmbio, 30 min p/ clima). Sem cache,
  // cada tela batia no provedor e cada uma podia mostrar um número
  // diferente do mesmo fato.
  let currencyCache: { data: unknown; timestamp: number } | null = null;
  const weatherCache = new Map<string, { data: unknown; timestamp: number }>();
  const CURRENCY_TTL_MS = 1000 * 60 * 10;
  const WEATHER_TTL_MS = 1000 * 60 * 30;

  app.get('/api/external/currency', async (_req, res) => {
    try {
      if (currencyCache && Date.now() - currencyCache.timestamp < CURRENCY_TTL_MS) {
        return res.json(currencyCache.data);
      }
      const response = await fetch('https://api.frankfurter.app/latest?from=USD&to=BRL,EUR,GBP');
      if (!response.ok) throw new Error('Failed to fetch from Frankfurter');
      const data = await response.json();
      currencyCache = { data, timestamp: Date.now() };
      res.json(data);
    } catch (error) {
      console.error("Currency API error:", error);
      res.status(500).json({ error: "Failed to fetch live currency data" });
    }
  });

  app.get('/api/external/weather/:city', async (req, res) => {
    try {
      const { city } = req.params;
      const cached = weatherCache.get(city.toLowerCase());
      if (cached && Date.now() - cached.timestamp < WEATHER_TTL_MS) {
        return res.json(cached.data);
      }
      const response = await fetch(`https://wttr.in/${city}?format=j1`);
      if (!response.ok) throw new Error('Failed to fetch from wttr.in');
      const data = await response.json();
      
      // Simplificar o retorno para o frontend
      const current = data.current_condition[0];
      const simplified = {
        temp: current.temp_C,
        condition: current.weatherDesc[0].value,
        humidity: current.humidity,
        feelsLike: current.FeelsLikeC,
        city: data.nearest_area[0].areaName[0].value
      };
      
      weatherCache.set(city.toLowerCase(), { data: simplified, timestamp: Date.now() });
      res.json(simplified);
    } catch (error) {
      console.error("Weather API error:", error);
      res.status(500).json({ error: "Failed to fetch weather data" });
    }
  });

  app.get('/api/external/advisory/:country', async (req, res) => {
    try {
      const { country } = req.params;
      const response = await fetch(`https://www.travel-advisory.info/api?countrycode=${country}`);
      if (!response.ok) throw new Error('Failed to fetch from Travel Advisory');
      const data = await response.json();
      
      const info = data.data[country];
      res.json({
        score: info.advisory.score,
        message: info.advisory.message,
        updated: info.advisory.updated,
        source: info.advisory.source
      });
    } catch (error) {
      console.error("Advisory API error:", error);
      res.status(500).json({ error: "Failed to fetch advisory data" });
    }
  });

  app.get('/api/aircraft', async (req, res) => {
    try {
      await ensureTestModeLoaded();
      const aircraft = await getAircraft();
      const { search, limit } = req.query;
      let filtered = aircraft;
      
      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        filtered = aircraft.filter(a => 
          a.name.toLowerCase().includes(q) || 
          (a.iataCode && a.iataCode.toLowerCase().includes(q))
        );
      }
      
      const maxResults = limit ? parseInt(limit as string) : 100;
      res.json(filtered.slice(0, maxResults));
    } catch (error) {
      console.error('Aircraft fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch aircraft' });
    }
  });

  // Initialize reference data cache on startup (non-blocking)
  initializeReferenceData().catch(err => console.error("Reference data init failed:", err));

  // === BOOKING ROUTES ===

  // Create Booking & Checkout Session
  app.post('/api/bookings', purchaseGate, async (req, res) => {
    try {
        await ensureTestModeLoaded();
        const settings = await storage.getSiteSettings();
        const isTestModeActive = settings?.testMode ?? true;

        if (isTestModeActive) {
          console.log("[TEST MODE] Booking created in test mode - Stripe test keys will be used (no real charges)");
        } else {
          if (!hasLiveToken()) {
            console.warn("[PRODUCTION MODE] No DUFFEL_LIVE_TOKEN found - flight data comes from test API but payment will use live Stripe keys");
          }
          console.log("[PRODUCTION MODE] Creating real booking with live Stripe keys");
        }

        const bookingData = req.body;
        const resolvedUserId = getRequestUserId((req as any).user);
        const resolvedContactEmail = bookingData.contactEmail;
        const commissionRate = settings?.commissionPercentage ? parseFloat(settings.commissionPercentage) / 100 : 0.085;
        const requestedOfferId = typeof bookingData?.flightData?.id === "string" ? bookingData.flightData.id : null;

        if (!resolvedContactEmail) {
          return res.status(400).json({ error: "Contact email is required" });
        }

        // Gate jurídico único (27/dez/2026): residência do PERFIL
        // cadastrado, cruzada com a declarada — divergência/ausência
        // em live é fail-closed; país primeiro, estado só se US.
        const seller = await enforceSellerGate(req, res, {
          declared: declaredResidenceFromBody(bookingData),
          testMode: isTestModeActive,
        });
        if (!seller) return;
        if (bookingData.paymentMethod && seller.country &&
            !bnplAllowed({ method: bookingData.paymentMethod, customerCountry: seller.country })) {
          return res.status(403).json({ error: "Installments are available only in the United States. Payment in full in USD.", code: "bnpl_us_only" });
        }

        let refreshedBreakdown: { baseAmount?: string | null; taxAmount?: string | null } = {};
        if (requestedOfferId) {
          const refreshedOffer = await refreshOffer(requestedOfferId);
          refreshedBreakdown = { baseAmount: refreshedOffer.baseAmount, taxAmount: refreshedOffer.taxAmount };
          if (!refreshedOffer.valid) {
            return res.status(409).json({
              error: "This fare is no longer available. Please search again.",
              code: "offer_unavailable",
            });
          }

          if (typeof refreshedOffer.price === "number" && Number.isFinite(refreshedOffer.price)) {
            const baggageExtrasTotal = Array.isArray(bookingData?.flightData?.baggageSelections)
              ? bookingData.flightData.baggageSelections.reduce(
                  (sum: number, b: any) => sum + (parseFloat(b?.price) || 0), 0)
              : 0;
            const refreshedMarkedUpPrice = parseFloat(
              (refreshedOffer.price * (1 + commissionRate) + baggageExtrasTotal).toFixed(2));
            const requestedTotalPrice = parseFloat(bookingData.totalPrice);
            if (Number.isFinite(requestedTotalPrice) && Math.abs(refreshedMarkedUpPrice - requestedTotalPrice) > 0.01) {
              return res.status(409).json({
                error: "This fare changed before checkout. Please review the updated price.",
                code: "offer_price_changed",
                updatedPrice: refreshedMarkedUpPrice,
                currency: refreshedOffer.currency || bookingData.currency || "USD",
              });
            }
          }
        }

        const price = parseFloat(bookingData.totalPrice);
        if (isNaN(price)) {
          console.error("[BOOKING ERROR] Invalid totalPrice:", bookingData.totalPrice);
          return res.status(400).json({ error: "Invalid total price provided." });
        }

        const commissionAmount = (price * (commissionRate / (1 + commissionRate))).toFixed(2);
        
        if (commissionAmount === "NaN") {
           console.error("[BOOKING ERROR] Commission calculation resulted in NaN. price:", price, "rate:", commissionRate);
           return res.status(500).json({ error: "Financial calculation error. Please try again." });
        }

        const flightDataWithMode = {
            ...bookingData.flightData,
            /* Base/taxas reconfirmados na oferta p/ o bilhete
               impresso itemizar o total (21/dez/2026). */
            ...(refreshedBreakdown.baseAmount ? { baseAmount: refreshedBreakdown.baseAmount } : {}),
            ...(refreshedBreakdown.taxAmount ? { taxAmount: refreshedBreakdown.taxAmount } : {}),
            _testMode: isTestModeActive,
        };

        const refCode = generateReferenceCode();
        console.log(`[BOOKING] Attempting to create booking ${refCode} for ${resolvedContactEmail}`);

        const [booking] = await db.insert(bookings).values({
            referenceCode: refCode,
            flightData: flightDataWithMode,
            passengerDetails: bookingData.passengerDetails || bookingData.passengers,
            totalPrice: price.toFixed(2),
            currency: bookingData.currency || 'USD',
            contactEmail: resolvedContactEmail,
            contactPhone: bookingData.contactPhone || null,
            commissionRate: commissionRate.toString(),
            commissionAmount: commissionAmount,
            status: 'pending',
            stripePaymentStatus: 'pending',
            userId: resolvedUserId ? String(resolvedUserId) : null
        }).returning();

        console.log(`[BOOKING] Successfully created booking ID ${booking.id} with ref ${refCode}`);

        // [TRAVEL INTELLIGENCE] Log the lifecycle event
        try {
          await storage.createBookingLog({
            bookingId: booking.id,
            event: 'created',
            message: `Booking created with reference ${refCode}`,
            metadata: { price, currency: booking.currency }
          });
        } catch (logErr) {
          console.error("[BOOKING WARNING] Failed to create booking log:", logErr);
        }

         if (resolvedUserId) {
           const passengerSummary = (bookingData.passengerDetails || bookingData.passengers || [])
             .map((p: any) => `${p.givenName || ''} ${p.familyName || ''}`.trim())
             .filter(Boolean)
             .join(', ');

          // [TRAVEL INTELLIGENCE] Update centralized CRM Customer profile
          try {
            await storage.createCustomer({
              userId: String(resolvedUserId),
              fullName: passengerSummary.split(',')[0], // Primary passenger
              email: resolvedContactEmail,
              phone: bookingData.contactPhone || null
            }).catch(() => { /* Silence duplicate visitorId unique constraint errors */ });

            await db
              .update(customerProfiles)
              .set({
                preferredAirport: flightDataWithMode.originCode || flightDataWithMode.origin || null,
                lastActiveBookingId: booking.id,
                lastActiveOfferId: requestedOfferId,
                savedPassengers: (bookingData.passengerDetails || bookingData.passengers || []).map((passenger: any) => ({
                  type: passenger.type,
                  givenName: passenger.givenName,
                  familyName: passenger.familyName,
                  bornOn: passenger.bornOn,
                  documentType: passenger.documentType,
                  nationality: passenger.nationality,
                })),
                updatedAt: new Date(),
              })
              .where(eq(customerProfiles.userId, String(resolvedUserId)));
          } catch (crmErr) {
            console.error("[BOOKING WARNING] Failed to update CRM customer profile:", crmErr);
          }
        }

        const flightInfo = bookingData.flightData || {};
        const stripe = await getUncachableStripeClient();

        const passengerSummary = (bookingData.passengerDetails || bookingData.passengers || [])
          .map((p: any) => `${p.givenName || ''} ${p.familyName || ''}`.trim())
          .filter(Boolean)
          .join(', ');

        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(price * 100),
          currency: (bookingData.currency || 'USD').toLowerCase(),
          automatic_payment_methods: { enabled: true },
          description: `Michels Travel Booking ${refCode}: ${flightInfo.originCode || flightInfo.origin || ''} → ${flightInfo.destinationCode || flightInfo.destination || ''}`,
          statement_descriptor: 'MICHELS TRAVEL',
          statement_descriptor_suffix: refCode.substring(0, 22),
          receipt_email: resolvedContactEmail || undefined,
          metadata: {
            bookingId: String(booking.id),
            referenceCode: refCode,
            origin: flightInfo.originCode || flightInfo.origin || '',
            destination: flightInfo.destinationCode || flightInfo.destination || '',
            airline: flightInfo.airline || '',
            flightNumber: flightInfo.flightNumber || '',
            departureDate: flightInfo.departureTime ? flightInfo.departureTime.split('T')[0] : '',
            passengerCount: String(bookingData.passengerDetails?.length || bookingData.passengers?.length || 1),
            cabinClass: flightInfo.cabinClass || 'economy',
            contactEmail: resolvedContactEmail || '',
            contactPhone: bookingData.contactPhone || '',
            passengerSummary,
          },
        });

        await db.update(bookings)
            .set({ stripePaymentIntentId: paymentIntent.id })
            .where(eq(bookings.id, booking.id));

        res.status(201).json({
          booking: publicBooking(booking as unknown as Record<string, unknown>),
          clientSecret: paymentIntent.client_secret,
          testMode: isTestModeActive 
        });

      } catch (error: any) {
        const isTestModeForLog = (await storage.getSiteSettings())?.testMode ?? true;
        console.error(`[CRITICAL] Booking creation error [${isTestModeForLog ? 'TEST' : 'LIVE'} mode]:`, error);
        
        // Log more specifics about where it might have failed
        if (error.stack) {
          console.error("[CRITICAL] Error stack:", error.stack);
        }

        let userMessage: string;
        if (error?.type === 'StripeInvalidRequestError') {
          userMessage = `Payment service configuration error (${error.message}). Please contact support.`;
          console.error("[STRIPE ERROR] Invalid Request:", error.message);
        } else if (error?.type === 'StripeAuthenticationError') {
          userMessage = "Payment service authentication failed. Please contact support.";
        } else if (error?.message?.includes('No Stripe')) {
          userMessage = `Payment keys not configured for ${isTestModeForLog ? 'test' : 'live'} mode. Please contact support.`;
        } else if (error?.message?.includes('Stripe')) {
          userMessage = `Payment processing error: ${error.message}`;
        } else if (error?.code === '23505') { // Postgres Unique Violation
          userMessage = "A technical error occurred during booking. Please try one more time.";
          console.error("[DB ERROR] Unique constraint violation:", error.detail);
        } else {
          userMessage = `Failed to create booking: ${error.message || 'Unknown error'}. Please try again.`;
        }
        res.status(500).json({ error: userMessage });
    }
  });

  // Minhas Viagens: reservas do usuário logado (só as dele).
  app.get('/api/bookings', async (req, res) => {
    try {
      const userId = getRequestUserId((req as any).user);
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const userBookings = await storage.getBookings(userId);
      res.json(userBookings.map((b) => publicBooking(b as unknown as Record<string, unknown>)));
    } catch (error) {
      console.error("List bookings error:", error);
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  // Lookup booking by reference code + email (public, for customers)
  // MUST be before /api/bookings/:id to avoid 'lookup' being treated as an id
  app.get('/api/bookings/lookup', async (req, res) => {
    try {
      const { reference, email } = req.query;
      if (!reference || !email) {
        return res.status(400).json({ error: "Reference code and email are required" });
      }
      const refCode = (reference as string).toUpperCase().trim();
      const emailStr = (email as string).toLowerCase().trim();
      
      const booking = await storage.getBookingByReferenceAndEmail(refCode, emailStr);
      if (!booking) {
        return res.status(404).json({ error: "Booking not found. Please check your reference code and email." });
      }
      res.json(publicBooking(booking as unknown as Record<string, unknown>));
    } catch (error) {
      console.error("Booking lookup error:", error);
      res.status(500).json({ error: "Failed to lookup booking" });
    }
  });

  const emailSentCache = new Set<string>();

  app.post('/api/bookings/:id/send-confirmation', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (emailSentCache.has(id) || booking.confirmationEmailSent) {
        return res.json({ sent: false, message: "Confirmation email already sent for this booking" });
      }

      /* Fail-closed: e-mail de confirmação é o documento de resolução
         do cliente — só sai com e-ticket verificado. Pagamento sem
         emissão não vira "confirmado" no e-mail. */
      if (booking.ticketStatus !== 'issued' || !booking.ticketNumber) {
        return res.json({
          sent: false,
          code: "ticket_not_issued",
          message: "Confirmation email is sent once the e-ticket is issued.",
        });
      }

      const sent = await sendBookingConfirmationEmail({
        referenceCode: booking.referenceCode || `MT-${booking.id}`,
        contactEmail: booking.contactEmail,
        contactPhone: booking.contactPhone,
        totalPrice: booking.totalPrice,
        currency: booking.currency || 'USD',
        status: booking.status || 'pending',
        flightData: booking.flightData,
        passengerDetails: (booking.passengerDetails as any[]) || [],
        createdAt: booking.createdAt?.toString() || new Date().toISOString(),
        bookingReference: booking.duffelBookingReference,
        ticketNumbers: booking.ticketNumber.split(',').map((t: string) => t.trim()).filter(Boolean),
      });

      if (sent) {
        emailSentCache.add(id);
        await db.update(bookings)
          .set({ confirmationEmailSent: true })
          .where(eq(bookings.id, id));
      }

      res.json({ sent, message: sent ? "Confirmation email sent." : "Confirmation email could not be sent yet." });
    } catch (error) {
      console.error("Confirmation email error:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  });

  /* Pedido de confirmação por e-mail (MIA, tela final — ordem
     presidente 18/dez 23:47): SMTP ainda não envia, então o pedido
     entra numa fila honesta e a tela NÃO promete envio. Fail-closed:
     só dono/prova referência+e-mail; dedupe por reserva pendente.
     Quando o SMTP existir, o disparo consome esta fila. */
  let emailQueueReady: Promise<void> | null = null;
  const ensureEmailQueue = () => {
    if (!emailQueueReady) {
      emailQueueReady = (async () => {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS confirmation_email_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            booking_id TEXT NOT NULL,
            reference_code TEXT,
            email TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
            source TEXT DEFAULT 'mia-checkout-success',
            created_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
          )`);
        await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_conf_email_req_status ON confirmation_email_requests(status)`);
      })().catch((err) => { emailQueueReady = null; throw err; });
    }
    return emailQueueReady;
  };

  app.post('/api/bookings/:id/request-confirmation-email', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });
      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      /* SMTP ativo + e-ticket emitido: envia de verdade agora (a fila
         só guarda o que ainda não pôde sair). Sem SMTP ou sem
         emissão, cai na fila honesta abaixo — nunca promete envio. */
      if (!booking.confirmationEmailSent && booking.ticketStatus === 'issued' && booking.ticketNumber) {
        const sentNow = await maybeSendIssuedConfirmation(booking, async () => {
          await db.update(bookings).set({ confirmationEmailSent: true }).where(eq(bookings.id, id));
        });
        if (sentNow) {
          await ensureEmailQueue().catch(() => {});
          await db.execute(sql`
            UPDATE confirmation_email_requests SET status = 'sent', updated_at = NOW()
            WHERE booking_id = ${id} AND status = 'queued'`).catch(() => {});
          return res.json({ queued: false, sent: true, code: "sent" });
        }
      }
      await ensureEmailQueue();
      const existing = await db.execute(sql`
        SELECT id FROM confirmation_email_requests
        WHERE booking_id = ${id} AND status = 'queued' LIMIT 1`);
      const rows = (existing as any).rows ?? existing;
      if (Array.isArray(rows) && rows.length > 0) {
        return res.json({ queued: true, sent: false, code: "already_queued" });
      }
      await db.execute(sql`
        INSERT INTO confirmation_email_requests (booking_id, reference_code, email)
        VALUES (${id}, ${booking.referenceCode || null}, ${booking.contactEmail})`);
      return res.json({ queued: true, sent: false, code: "queued_smtp_pending" });
    } catch (error) {
      console.error("Confirmation email request error:", error);
      res.status(500).json({ error: "Failed to register email request" });
    }
  });

  // Logs da reserva: só dono/admin/prova referência+e-mail.
  app.get('/api/bookings/:id/logs', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });
      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      const logs = await storage.getBookingLogs(id);
      res.json(logs);
    } catch (error) {
      console.error("Booking logs error:", error);
      res.status(500).json({ error: "Failed to fetch logs" });
    }
  });


  // Reserva por ID: dono/admin/prova referência+e-mail (nunca aberta).
  app.get('/api/bookings/:id', async (req, res) => {
    // Sem login/admin/prova referência+e-mail: 401 antes de tocar o
    // banco (auditoria 15/dez/2026: era 500 sem login).
    const hasProof = typeof req.query.reference === "string" && typeof req.query.email === "string";
    if (!getRequestUserId((req as any).user) && !isAdminRequest(req) && !hasProof) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const id = req.params.id as string;
      if (!id) {
        return res.status(400).json({ error: "Invalid booking ID" });
      }
      const booking = await storage.getBooking(id);
      if (!booking) {
        return res.status(404).json({ error: "Booking not found" });
      }
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      res.json(publicBooking(booking as unknown as Record<string, unknown>));
    } catch (error) {
      console.error("Get booking error:", error);
      res.status(500).json({ error: "Failed to fetch booking" });
    }
  });

  // === SEAT MAP & SERVICES ROUTES ===

  app.get('/api/flights/:offerId/seat-map', async (req, res) => {
    try {
      const { getSeatMaps } = await import('./services/duffel');
      const seatMaps = await getSeatMaps(req.params.offerId);
      if (!seatMaps || seatMaps.length === 0) {
        return res.json({ available: false, cabins: [], seatMaps: [] });
      }

      const seatMarkupRate = await getCommissionRate();
      const processed = seatMaps.map((sm: any) => ({
        segmentId: sm.segmentId,
        cabins: (sm.cabins || []).map((cabin: any) => ({
          cabinClass: cabin.cabinClass || 'economy',
          aisles: cabin.aisles || 1,
          wings: cabin.wings || null,
          rows: (cabin.rows || []).map((row: any) => ({
            sections: (row.sections || []).map((section: any) => ({
              elements: (section.elements || []).map((el: any) => {
                if (el.type === 'seat') {
                  const rawPrice = el.totalAmount || null;
                  return {
                    type: 'seat',
                    designator: el.designator || '',
                    name: el.name || undefined,
                    available: el.available ?? false,
                    disclosures: el.disclosures || [],
                    price: rawPrice && el.available ? parseFloat((parseFloat(rawPrice) * (1 + seatMarkupRate)).toFixed(2)).toString() : null,
                    currency: el.totalCurrency || null,
                    serviceId: el.serviceId || null,
                  };
                }
                return { type: el.type };
              }),
            })),
          })),
        })),
      }));

      res.json({ available: true, seatMaps: processed });
    } catch (error) {
      console.error("Seat map error:", error);
      res.json({ available: false, cabins: [], seatMaps: [] });
    }
  });

  app.get('/api/flights/:offerId/services', async (req, res) => {
    try {
      const { getOfferServices } = await import('./services/duffel');
      const services = await getOfferServices(req.params.offerId);

      const serviceMarkupRate = await getCommissionRate();
      const markedUpServices = services.map((s: any) => ({
        ...s,
        totalAmount: s.totalAmount ? parseFloat((parseFloat(s.totalAmount) * (1 + serviceMarkupRate)).toFixed(2)).toString() : s.totalAmount,
      }));

      const baggageServices = markedUpServices.filter((s: any) => s.type === 'baggage');
      const seatServices = markedUpServices.filter((s: any) => s.type === 'seat');
      const otherServices = markedUpServices.filter((s: any) => s.type !== 'baggage' && s.type !== 'seat');

      res.json({
        baggage: baggageServices,
        seats: seatServices,
        other: otherServices,
        all: markedUpServices,
      });
    } catch (error) {
      console.error("Services error:", error);
      res.json({ baggage: [], seats: [], other: [], all: [] });
    }
  });

  // Booking-specific Seat Map & Services
  app.get('/api/bookings/:id/seat-map', async (req, res) => {
    try {
      const booking = await storage.getBooking(req.params.id);
      if (!booking) {
        return res.status(404).json({ error: "Booking not found" });
      }
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (!booking.duffelOrderId) {
        return res.status(404).json({ error: "Booking or Duffel order not found" });
      }

      const { getOrderSeatMaps } = await import('./services/duffel');
      const seatMaps = await getOrderSeatMaps(booking.duffelOrderId);
      
      const seatMarkupRate = await getCommissionRate();
      const processed = seatMaps.map((sm: any) => ({
        segmentId: sm.segmentId,
        cabins: (sm.cabins || []).map((cabin: any) => ({
          cabinClass: cabin.cabinClass || 'economy',
          aisles: cabin.aisles || 1,
          wings: cabin.wings || null,
          rows: (cabin.rows || []).map((row: any) => ({
            sections: (row.sections || []).map((section: any) => ({
              elements: (section.elements || []).map((el: any) => {
                if (el.type === 'seat') {
                  const rawPrice = el.totalAmount || null;
                  return {
                    type: 'seat',
                    designator: el.designator || '',
                    name: el.name || undefined,
                    available: el.available ?? false,
                    disclosures: el.disclosures || [],
                    price: rawPrice && el.available ? parseFloat((parseFloat(rawPrice) * (1 + seatMarkupRate)).toFixed(2)).toString() : null,
                    currency: el.totalCurrency || null,
                    serviceId: el.serviceId || null,
                  };
                }
                return { type: el.type };
              }),
            })),
          })),
        })),
      }));

      res.json({ available: true, seatMaps: processed });
    } catch (error) {
      console.error("Booking seat map error:", error);
      res.json({ available: false, seatMaps: [] });
    }
  });

  app.post('/api/bookings/:id/services', async (req, res) => {
    try {
      const { services } = req.body;
      const booking = await storage.getBooking(req.params.id);
      if (!booking) {
        return res.status(404).json({ error: "Booking not found" });
      }
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (!booking.duffelOrderId) {
        return res.status(404).json({ error: "Booking or Duffel order not found" });
      }

      const { addOrderServices } = await import('./services/duffel');
      const success = await addOrderServices(booking.duffelOrderId, services);
      
      if (success) {
        res.json({ success: true });
      } else {
        res.status(500).json({ error: "Failed to add services via Duffel" });
      }
    } catch (error) {
      console.error("Add services error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post('/api/bookings/:id/check-in', async (req, res) => {
    try {
      const { passengers } = req.body;
      const booking = await storage.getBooking(req.params.id);
      if (!booking) {
        return res.status(404).json({ error: "Booking not found" });
      }
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (!booking.duffelOrderId) {
        return res.status(404).json({ error: "Booking or Duffel order not found" });
      }

      const { updateOrderPassengers } = await import('./services/duffel');
      const success = await updateOrderPassengers(booking.duffelOrderId, passengers);
      
      if (success) {
        // Update local booking status if needed
        await storage.updateBooking(booking.id, {
          passengerDetails: passengers,
        });

        res.json({ success: true, message: "Check-in realizado com sucesso!" });
      } else {
        res.status(500).json({ error: "Falha ao realizar check-in via Duffel" });
      }
    } catch (error) {
      console.error("Check-in error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // === DESTINATION HIGHLIGHTS (Geoapify) ===
  const GEOAPIFY_API_KEY = process.env.GEOAPIFY_API_KEY || process.env.VITE_GEOAPIFY_API_KEY || "";

  async function fetchJson(url: string) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
    return await resp.json();
  }

  app.get('/api/destinations/highlights', async (req, res) => {
    try {
      if (!GEOAPIFY_API_KEY) {
        return res.status(500).json({ error: "Geoapify API key missing (set GEOAPIFY_API_KEY)" });
      }

      const {
        city = "",
        country = "us",
        lat,
        lon,
        radius = "20000",
        limit = "20",
        categories = "tourism.sights,tourism.attraction,tourism.museum,catering.restaurant,catering.cafe",
        lang = "en",
      } = req.query as Record<string, string>;

      let centerLat = lat ? parseFloat(lat) : null;
      let centerLon = lon ? parseFloat(lon) : null;

      // Geocode city if lat/lon not provided
      if ((!centerLat || !centerLon) && city) {
        const geoUrl = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(
          city,
        )}&lang=${lang}&filter=countrycode:${country}&limit=1&apiKey=${GEOAPIFY_API_KEY}`;
        const geo = await fetchJson(geoUrl);
        const feature = geo?.features?.[0];
        if (feature?.properties?.lat && feature?.properties?.lon) {
          centerLat = feature.properties.lat;
          centerLon = feature.properties.lon;
        }
      }

      if (!centerLat || !centerLon) {
        return res.status(400).json({ error: "Provide lat/lon or a valid city" });
      }

      const placesUrl = `https://api.geoapify.com/v2/places?categories=${encodeURIComponent(
        categories,
      )}&filter=circle:${centerLon},${centerLat},${radius}&bias=proximity:${centerLon},${centerLat}&lang=${lang}&limit=${limit}&apiKey=${GEOAPIFY_API_KEY}`;

      const data = await fetchJson(placesUrl);
      let items =
        data?.features?.map((f: any) => ({
          id: f.properties.place_id || f.properties.osm_id,
          name: f.properties.name || f.properties.address_line1,
          category: f.properties.categories,
          address: f.properties.formatted,
          city: f.properties.city || f.properties.county,
          country: f.properties.country,
          lat: f.properties.lat,
          lon: f.properties.lon,
          website: f.properties.website,
          wikipedia: f.properties.datasource?.raw?.wikipedia,
          rating: f.properties.rank || null,
          kinds: f.properties.kinds || null,
          distance_m: f.properties.distance || null,
        })) || [];

      // Fallback for curated cities if results are empty — SÓ lugares
      // reais com endereço real (nunca inventar atração). As distâncias
      // foram removidas (eram valores fixos sem medição — FACT_LOCK);
      // sem distance_m o cliente não exibe o selo de raio.
      if (items.length === 0) {
        if (city.toLowerCase().includes("lisboa") || city.toLowerCase().includes("lisbon")) {
          items = [
            { id: 'l1', name: 'Torre de Belém', address: 'Av. Brasília, 1400-038 Lisboa', distance_m: null, category: ['tourism.sight'] },
            { id: 'l2', name: 'Castelo de S. Jorge', address: 'R. de Santa Cruz do Castelo, 1100-129 Lisboa', distance_m: null, category: ['tourism.sight'] },
            { id: 'l3', name: 'Mosteiro dos Jerónimos', address: 'Praça do Império 1400-206 Lisboa', distance_m: null, category: ['tourism.sight'] },
          ];
        } else if (city.toLowerCase().includes("são paulo") || city.toLowerCase().includes("sao paulo")) {
          items = [
            { id: 'sp1', name: 'Museu de Arte de São Paulo (MASP)', address: 'Av. Paulista, 1578 - Bela Vista', distance_m: null, category: ['tourism.museum'] },
            { id: 'sp2', name: 'Parque Ibirapuera', address: 'Av. Pedro Álvares Cabral - Vila Mariana', distance_m: null, category: ['tourism.sight'] },
            { id: 'sp3', name: 'Mercado Municipal de São Paulo', address: 'R. Cantareira, 306 - Centro Histórico', distance_m: null, category: ['tourism.sight'] },
          ];
        } else if (city.toLowerCase().includes("orlando")) {
          items = [
            { id: 'orl1', name: 'Magic Kingdom Park', address: 'Walt Disney World Resort, Orlando, FL', distance_m: null, category: ['tourism.attraction'] },
            { id: 'orl2', name: 'Universal Studios Florida', address: 'Universal Blvd, Orlando, FL', distance_m: null, category: ['tourism.attraction'] },
            { id: 'orl3', name: 'Icon Park', address: 'International Dr, Orlando, FL', distance_m: null, category: ['tourism.sight'] },
          ];
        }
      }

      res.json({ center: { lat: centerLat, lon: centerLon }, total: items.length, items });
    } catch (error: any) {
      console.error("destinations/highlights error:", error?.message || error);

      // Fail-closed (QA 26/nov, rodada 2): sem dado real, lista vazia.
      // O cliente esconde o bloco quando items está vazio — nunca
      // exibir lugares inventados como se fossem resultado da busca.
      res.json({ center: { lat: 0, lon: 0 }, total: 0, items: [] });
    }
  });

  app.post('/api/bookings/:id/cancel', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }

      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        return res.json({ success: false, message: "Booking is already cancelled" });
      }

      // Sem rota real de cancelamento p/ checkout direto: NÃO marca
      // cancelada localmente (cancelamento falso). Erro honesto, reserva
      // continua ativa, equipe resolve. Idem qualquer reserva paga sem
      // ordem cancelável conhecida.
      if ((booking as any).provider === 'nuitee' || (booking.flightData as any)?.checkoutMode === 'direct') {
        return res.status(409).json({
          success: false,
          code: "cancellation_unavailable",
          message: "Online cancellation is not available for this booking yet. Your booking is still active; please contact Michel's Travel.",
        });
      }
      const duffelOrderId = (booking as any).duffelOrderId || (booking.flightData as any)?.duffelOrderId;
      let refundInfo = null;

      if (duffelOrderId) {
        const { cancelDuffelOrder } = await import('./services/duffel');
        refundInfo = await cancelDuffelOrder(duffelOrderId);
        /* Fail-closed: se a companhia não cancelou, a reserva NÃO é
           marcada cancelada aqui — cliente não pode ficar sem voo
           achando que cancelou (nem o contrário). */
        if (!refundInfo?.success) {
          return res.status(502).json({
            success: false,
            code: "airline_cancel_failed",
            message: "The airline did not confirm the cancellation. Your booking is still active; please contact us.",
          });
        }
      } else if (booking.stripePaymentStatus === 'paid') {
        return res.status(409).json({
          success: false,
          code: "paid_without_order",
          message: "This paid booking needs our team to cancel it. Please contact us.",
        });
      }

      await db.update(bookings)
        .set({ status: 'cancelled', ticketStatus: 'cancelled' })
        .where(eq(bookings.id, id));

      res.json({
        success: true,
        message: "Booking cancelled",
        refundAmount: refundInfo?.refundAmount || null,
        refundCurrency: refundInfo?.refundCurrency || null,
      });
    } catch (error) {
      console.error("Cancel booking error:", error);
      res.status(500).json({ error: "Failed to cancel booking" });
    }
  });

  app.get('/api/bookings/:id/refund-quote', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }

      const duffelOrderId = (booking.flightData as any)?.duffelOrderId;
      if (!duffelOrderId) {
        const conditions = (booking.flightData as any)?.conditions;
        return res.json({
          allowed: conditions?.refundBeforeDeparture?.allowed ?? false,
          penaltyAmount: conditions?.refundBeforeDeparture?.penaltyAmount || null,
          penaltyCurrency: conditions?.refundBeforeDeparture?.penaltyCurrency || null,
        });
      }

      const { getRefundQuote } = await import('./services/duffel');
      const quote = await getRefundQuote(duffelOrderId);
      res.json(quote);
    } catch (error) {
      console.error("Refund quote error:", error);
      res.status(500).json({ error: "Failed to get refund quote" });
    }
  });

  app.post('/api/bookings/:id/sync', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });
      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }

      const duffelOrderId = (booking as any).duffelOrderId || (booking.flightData as any)?.duffelOrderId;
      if (!duffelOrderId) {
        // P0-2: sem ordem Duffel = aguardando pagamento/emissão, não erro.
        return res.json({ synced: false, reason: "no_duffel_order", status: booking.status, message: "Aguardando pagamento — ainda sem ordem Duffel para sincronizar." });
      }

      const { syncDuffelOrder } = await import('./services/duffel');
      const syncResult = await syncDuffelOrder(duffelOrderId);

      if (!syncResult.synced) {
        return res.status(500).json({ error: "Failed to sync with Duffel" });
      }

      const updates: Record<string, any> = {};
      if (syncResult.bookingReference) {
        updates.duffelBookingReference = syncResult.bookingReference;
      }
      if (syncResult.ticketNumbers && syncResult.ticketNumbers.length > 0) {
        updates.ticketNumber = syncResult.ticketNumbers.join(', ');
        updates.ticketStatus = 'issued';
      }
      if (syncResult.status === 'cancelled') {
        updates.ticketStatus = 'cancelled';
      }
      if (syncResult.airlineInitiatedChanges && syncResult.airlineInitiatedChanges.length > 0) {
        updates.airlineInitiatedChanges = syncResult.airlineInitiatedChanges;
        if (!updates.ticketStatus || updates.ticketStatus === 'issued') {
          updates.ticketStatus = 'schedule_changed';
        }
      }
      updates.lastDuffelWebhookAt = new Date();

      if (Object.keys(updates).length > 0) {
        await db.update(bookings)
          .set(updates)
          .where(eq(bookings.id, id));

        // [TRAVEL INTELLIGENCE] Log sync events
        if (updates.ticketStatus === 'issued') {
          await storage.createBookingLog({
            bookingId: id,
            event: 'issued',
            message: `Tickets issued: ${updates.ticketNumber}`,
            metadata: { duffelOrderId }
          });
        } else {
          await storage.createBookingLog({
            bookingId: id,
            event: 'synced',
            message: 'Booking synchronized with Duffel',
            metadata: updates
          });
        }
      }

      const updatedBooking = await storage.getBooking(id);
      if (updates.ticketStatus === 'issued' && updatedBooking) {
        await maybeSendIssuedConfirmation(updatedBooking, async () => {
          await db.update(bookings).set({ confirmationEmailSent: true }).where(eq(bookings.id, id));
        }).catch((err) => console.error('[SYNC] Confirmation email failed:', err));
      }
      res.json({
        synced: true,
        booking: updatedBooking
          ? publicBooking(updatedBooking as unknown as Record<string, unknown>)
          : updatedBooking,
        duffelStatus: syncResult.status,
        availableActions: syncResult.availableActions,
        conditions: syncResult.conditions,
        documents: syncResult.documents,
        paymentStatus: syncResult.paymentStatus,
      });
    } catch (error) {
      console.error("Booking sync error:", error);
      res.status(500).json({ error: "Failed to sync booking" });
    }
  });

  app.post('/api/bookings/:id/change-request', async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      const userId = getRequestUserId(user);
      if (!isAdminRequest(req) && (!userId || booking.userId !== userId)) {
        return res.status(403).json({ error: "Access denied - you do not own this booking" });
      }

      const duffelOrderId = (booking as any).duffelOrderId || (booking.flightData as any)?.duffelOrderId;
      if (!duffelOrderId) {
        return res.status(400).json({ error: "No Duffel order linked - cannot change" });
      }

      const { slicesToRemove, slicesToAdd } = req.body;
      if (!slicesToRemove || !slicesToAdd) {
        return res.status(400).json({ error: "slicesToRemove and slicesToAdd are required" });
      }

      const { createOrderChangeRequest } = await import('./services/duffel');
      const result = await createOrderChangeRequest(duffelOrderId, slicesToRemove, slicesToAdd);

      if (!result) {
        return res.status(500).json({ error: "Failed to create change request with airline" });
      }

      res.json({
        changeRequestId: result.id,
        changeOffers: result.changeOffers,
      });
    } catch (error) {
      console.error("Order change request error:", error);
      res.status(500).json({ error: "Failed to create change request" });
    }
  });

  app.post('/api/bookings/:id/confirm-change', async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      const userId = getRequestUserId(user);
      if (!isAdminRequest(req) && (!userId || booking.userId !== userId)) {
        return res.status(403).json({ error: "Access denied - you do not own this booking" });
      }

      const { orderChangeOfferId } = req.body;
      if (!orderChangeOfferId) {
        return res.status(400).json({ error: "orderChangeOfferId is required" });
      }

      const { confirmOrderChange } = await import('./services/duffel');
      const success = await confirmOrderChange(orderChangeOfferId);

      if (!success) {
        return res.status(500).json({ error: "Failed to confirm flight change" });
      }

      const duffelOrderId = (booking as any).duffelOrderId || (booking.flightData as any)?.duffelOrderId;
      if (duffelOrderId) {
        const { syncDuffelOrder } = await import('./services/duffel');
        const syncResult = await syncDuffelOrder(duffelOrderId);
        if (syncResult.synced && syncResult.bookingReference) {
          await db.update(bookings)
            .set({ duffelBookingReference: syncResult.bookingReference, lastDuffelWebhookAt: new Date() })
            .where(eq(bookings.id, id));
        }
      }

      res.json({ success: true, message: "Flight change confirmed" });
    } catch (error) {
      console.error("Confirm order change error:", error);
      res.status(500).json({ error: "Failed to confirm flight change" });
    }
  });

  // === PROFILE ROUTES ===
  // Perfil complexo (20/dez/2026): seções completas em profileComplexRoutes.
  registerProfileComplexRoutes(app);

  app.get('/api/profile', async (req, res) => {
    const userId = getRequestUserId((req as any).user);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const fullUser = await storage.getUser(userId);
      if (!fullUser) return res.status(404).json({ error: "User not found" });

      const userBookings = await storage.getBookings(userId);
      res.json({
        id: fullUser.id,
        email: fullUser.email,
        firstName: (fullUser.displayName || '').split(' ')[0] || '',
        lastName: (fullUser.displayName || '').split(' ').slice(1).join(' ') || '',
        phone: fullUser.phone,
        profileImageUrl: fullUser.profileImageUrl,
        createdAt: fullUser.createdAt,
        bookingsCount: userBookings.length,
      });
    } catch (error) {
      console.error("Get profile error:", error);
      res.status(500).json({ error: "Failed to get profile" });
    }
  });

  app.patch('/api/profile', async (req, res) => {
    const userId = getRequestUserId((req as any).user);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const { firstName, lastName, phone } = req.body;
      const updates: Record<string, string> = {};
      if (typeof firstName === 'string') updates.firstName = firstName.trim();
      if (typeof lastName === 'string') updates.lastName = lastName.trim();
      if (typeof phone === 'string') updates.phone = phone.trim();

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: "No valid fields to update" });
      }

      const updated = await storage.updateUserProfile(userId, updates);
      res.json({
        id: updated.id,
        email: updated.email,
        firstName: (updated.displayName || '').split(' ')[0] || '',
        lastName: (updated.displayName || '').split(' ').slice(1).join(' ') || '',
        phone: updated.phone,
        profileImageUrl: updated.profileImageUrl,
        createdAt: updated.createdAt,
      });
    } catch (error) {
      console.error("Update profile error:", error);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });

  // === STRIPE ROUTES ===

  app.get('/api/stripe-key', async (_req, res) => {
    try {
      const { getStripePublishableKey } = await import('./stripeClient');
      const key = await getStripePublishableKey();
      res.json({ publishableKey: key });
    } catch (error) {
      console.error('Failed to get Stripe publishable key:', error);
      res.status(500).json({ error: 'Stripe not configured' });
    }
  });

  app.post('/api/bookings/:id/verify-payment', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }

      /* Gate 18/dez/2026: pago+confirmado SEM ordem Duffel não é
         fim de linha — verify vira retry de emissão (MT-2WFSVQ
         ficou failed sem caminho de volta). Só retorna cedo com
         ordem existente ou bilhete emitido. */
      const needsIssuanceRetry = !booking.duffelOrderId && booking.ticketStatus !== 'issued';
      if ((booking.status === 'confirmed' || booking.stripePaymentStatus === 'paid') && !needsIssuanceRetry) {
        return res.json({ verified: true, status: 'confirmed', ticketStatus: booking.ticketStatus, booking: publicBooking(booking as unknown as Record<string, unknown>) });
      }
      const paymentId = booking.stripePaymentIntentId;

      if (paymentId) {
        try {
          const { getUncachableStripeClient } = await import('./stripeClient');
          const stripe = await getUncachableStripeClient();

          let paymentSucceeded = false;
          let receiptUrl = booking.stripeReceiptUrl;

          if (paymentId.startsWith('cs_')) {
            const session = await stripe.checkout.sessions.retrieve(paymentId);
            if (session.payment_status === 'paid') {
              paymentSucceeded = true;
              if (!receiptUrl && session.payment_intent) {
                try {
                  const pi = await stripe.paymentIntents.retrieve(session.payment_intent as string, { expand: ['latest_charge'] });
                  receiptUrl = (pi.latest_charge as any)?.receipt_url || null;
                } catch {}
              }
            }
          } else if (paymentId.startsWith('pi_')) {
            const pi = await stripe.paymentIntents.retrieve(paymentId, { expand: ['latest_charge'] });
            if (pi.status === 'succeeded') {
              paymentSucceeded = true;
              receiptUrl = receiptUrl || (pi.latest_charge as any)?.receipt_url || null;
            }
          }

          if (paymentSucceeded) {
            // Check if we need to create Duffel order
            let duffelOrderId = booking.duffelOrderId;
            let duffelRef = booking.duffelBookingReference;
            let ticketNumbers: string[] = booking.ticketNumber
              ? booking.ticketNumber.split(',').map((t: string) => t.trim()).filter(Boolean)
              : [];
            let ticketFailed = false;
            let ticketError: string | null = null;

            if (!duffelOrderId) {
              try {
                const { createDuffelOrder, resolveOfferPassengerId } = await import('./services/duffel');
                const flightData = booking.flightData as any;
                const passengerDetails = (booking.passengerDetails as any[]) || [];
                
                // Construct Duffel passengers with IDs from the offer
                const offerPassengers = flightData.passengers || [];
                const primaryPax = passengerDetails[0] || {};
                const resolvedPrimaryEmail = primaryPax.email || booking.contactEmail || "";
                const resolvedPrimaryPhone = primaryPax.phoneNumber || booking.contactPhone || "";
                const duffelPassengers = passengerDetails.map((pax, idx) => {
                  // Link to offer passenger ID by index if not provided
                  // (busca normaliza passengerId, não id — gate 18/dez/2026)
                  const offerPaxId = resolveOfferPassengerId(offerPassengers, idx, pax);
                  return {
                    passengerId: offerPaxId,
                    givenName: pax.givenName,
                    familyName: pax.familyName,
                    bornOn: pax.bornOn,
                    gender: pax.gender,
                    email: idx === 0 ? (pax.email || resolvedPrimaryEmail) : resolvedPrimaryEmail,
                    phoneNumber: idx === 0 ? (pax.phoneNumber || resolvedPrimaryPhone) : resolvedPrimaryPhone,
                    type: pax.type || "adult",
                    title: pax.title,
                    documentType: pax.documentType || "passport",
                    documentNumber: pax.documentNumber || pax.passportNumber,
                    documentExpiryDate: pax.documentExpiryDate || pax.passportExpiryDate,
                    documentIssuingCountry: pax.documentIssuingCountry || pax.passportIssuingCountry,
                    nationality: pax.nationality,
                  } as any;
                });

                const baggageSelections = Array.isArray(flightData.baggageSelections)
                  ? flightData.baggageSelections
                      .filter((b: any) => b?.serviceId && b?.quantity > 0)
                      .map((b: any) => ({ serviceId: b.serviceId, quantity: b.quantity }))
                  : [];
                const orderResult = await createDuffelOrder(
                  flightData.id,
                  duffelPassengers,
                  baggageSelections
                );

                if (orderResult) {
                  duffelOrderId = orderResult.orderId;
                  duffelRef = orderResult.bookingReference;
                  ticketNumbers = orderResult.ticketNumbers;

                  await storage.createBookingLog({
                    bookingId: id,
                    event: 'order_created',
                    message: `Duffel order created: ${duffelOrderId} (Ref: ${duffelRef})`,
                    metadata: { duffelOrderId, duffelRef, ticketNumbers }
                  });
                } else {
                  ticketFailed = true;
                }
              } catch (duffelErr: any) {
                console.error('Failed to create Duffel order after payment:', duffelErr);
                ticketFailed = true;
                ticketError = duffelErr?.message || 'Duffel order creation failed';
              }
            }

            /* Fail-closed (Frente 2, 17/dez/2026): pagamento aprovado
               sem emissão fica VISÍVEL como ticketStatus 'failed' +
               log, nunca como reserva boa sem bilhete; "issued" só
               com e-ticket verificado. O e-mail de confirmação é
               barrado até lá (send-confirmation/webhook). */
            const ticketIssued = ticketNumbers.length > 0 || booking.ticketStatus === 'issued';
            if (ticketFailed) {
              await storage.createBookingLog({
                bookingId: id,
                event: 'order_failed',
                message: `Duffel order failed after payment: ${ticketError || 'unknown error'}`,
                metadata: { ticketError },
              }).catch(() => {});
            }
            const [updated] = await db.update(bookings)
              .set({
                status: 'confirmed',
                stripePaymentStatus: 'paid',
                duffelOrderId: duffelOrderId || undefined,
                duffelBookingReference: duffelRef || undefined,
                ticketStatus: ticketIssued ? 'issued' : ticketFailed ? 'failed' : (duffelOrderId ? 'pending' : booking.ticketStatus || 'pending'),
                ...(ticketNumbers.length > 0 ? { ticketNumber: ticketNumbers.join(', ') } : {}),
                ...(receiptUrl ? { stripeReceiptUrl: receiptUrl } : {}),
              })
              .where(eq(bookings.id, id))
              .returning();

            if (updated.ticketStatus === 'issued') {
              await maybeSendIssuedConfirmation(updated, async () => {
                await db.update(bookings).set({ confirmationEmailSent: true }).where(eq(bookings.id, id));
              }).catch((err) => console.error('[VERIFY] Confirmation email failed:', err));
            }

            return res.json({
              verified: true,
              status: 'confirmed',
              ticketStatus: updated.ticketStatus,
              booking: publicBooking(updated as unknown as Record<string, unknown>),
            });
          }
        } catch (stripeErr) {
          console.error('Payment verification error:', stripeErr);
        }
      }

      res.json({ verified: false, status: booking.status, booking: publicBooking(booking as unknown as Record<string, unknown>) });
    } catch (error) {
      console.error("Payment verification error:", error);
      res.status(500).json({ error: "Failed to verify payment" });
    }
  });

  app.get('/api/bookings/:id/receipt', async (req, res) => {
    try {
      const id = req.params.id as string;
      if (!id) return res.status(400).json({ error: "Invalid booking ID" });

      const booking = await storage.getBooking(id);
      if (!booking) return res.status(404).json({ error: "Booking not found" });

      if (!bookingAccessAllowed(req, booking)) {
        return res.status(403).json({ error: "Access denied" });
      }

      if (booking.stripeReceiptUrl) {
        return res.json({ receiptUrl: booking.stripeReceiptUrl });
      }

      if (booking.stripePaymentIntentId && booking.stripePaymentIntentId.startsWith('pi_')) {
        try {
          const { getUncachableStripeClient } = await import('./stripeClient');
          const stripe = await getUncachableStripeClient();
          const pi = await stripe.paymentIntents.retrieve(booking.stripePaymentIntentId, { expand: ['latest_charge'] });
          const receiptUrl = (pi.latest_charge as any)?.receipt_url || null;
          if (receiptUrl) {
            await db.update(bookings)
              .set({ stripeReceiptUrl: receiptUrl })
              .where(eq(bookings.id, id));
            return res.json({ receiptUrl });
          }
        } catch (err: any) {
          console.error('Receipt URL fetch error:', err?.message);
        }
      }

      res.json({ receiptUrl: null });
    } catch (error) {
      console.error("Receipt URL error:", error);
      res.status(500).json({ error: "Failed to get receipt" });
    }
  });

  // Get user subscription
  app.get('/api/subscription', async (req, res) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const dbUser = await storage.getUser(user.id);
    if (!dbUser?.stripeSubscriptionId) {
      return res.json({ subscription: null });
    }

    const subscription = await storage.getSubscription(dbUser.stripeSubscriptionId);
    res.json({ subscription });
  });

  // Create checkout session
  app.post('/api/checkout', purchaseGate, async (req, res) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const dbUser = await storage.getUser(user.id);
    if (!dbUser) {
        return res.status(404).json({ error: "User not found" });
    }
    const { priceId } = req.body;

    // Gate jurídico único (27/dez/2026): mesma regra do /api/bookings.
    const checkoutSettings = await storage.getSiteSettings();
    const checkoutTestMode = checkoutSettings?.testMode ?? true;
    const seller = await enforceSellerGate(req, res, { testMode: checkoutTestMode });
    if (!seller) return;

    // Create or get customer
    let customerId = dbUser.stripeCustomerId;
    if (!customerId) {
      const customer = await stripeService.createCustomer(dbUser.email || "", dbUser.id);
      await storage.updateUserStripeInfo(dbUser.id, { stripeCustomerId: customer.id });
      customerId = customer.id;
    }

    // Create checkout session
    const session = await stripeService.createCheckoutSession(
      customerId,
      priceId,
      `${req.protocol}://${req.get('host')}/checkout/success`,
      `${req.protocol}://${req.get('host')}/checkout/cancel`
    );

    res.json({ url: session.url });
  });

  // List products
  app.get('/api/products', async (req, res) => {
    const products = await storage.listProducts();
    res.json({ data: products });
  });

  // List products with prices (joined)
  app.get('/api/products-with-prices', async (req, res) => {
    const rows = await storage.listProductsWithPrices();

    // Group prices by product
    const productsMap = new Map();
    for (const row of rows) {
      if (!productsMap.has(row.product_id)) {
        productsMap.set(row.product_id, {
          id: row.product_id,
          name: row.product_name,
          description: row.product_description,
          active: row.product_active,
          prices: []
        });
      }
      if (row.price_id) {
        productsMap.get(row.product_id).prices.push({
          id: row.price_id,
          unit_amount: row.unit_amount,
          currency: row.currency,
          recurring: row.recurring,
          active: row.price_active,
        });
      }
    }

    res.json({ data: Array.from(productsMap.values()) });
  });

  // List prices
  app.get('/api/prices', async (req, res) => {
    const prices = await storage.listPrices();
    res.json({ data: prices });
  });

  // Get prices for a specific product
  app.get('/api/products/:productId/prices', async (req, res) => {
    const { productId } = req.params;

    // Validate product exists (productId should be the id from stripe.products)
    const product = await storage.getProduct(productId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const prices = await storage.getPricesForProduct(productId);
    res.json({ data: prices });
  });

  // === ADMIN ROUTES ===
  
  // Admin Stats
  app.get('/api/admin/stats', requireAdmin, async (req, res) => {
    try {
      const allBookings = await db.select().from(bookings);
      const totalBookings = allBookings.length;
      // P0-3 (2026-12-11): fonte financeira única. Canceladas fora do
      // volume/comissão (antes inflavam o KPI e divergiam do ledger).
      const activeBookings = allBookings.filter(b => b.status !== 'cancelled' && b.status !== 'refunded');
      const totalRevenue = activeBookings.reduce((acc, b) => acc + Number(b.totalPrice || 0), 0);
      const totalCommission = activeBookings.reduce((acc, b) => acc + (Number(b.commissionAmount) || 0), 0);
      const finance = {
        grossActive: Math.round(totalRevenue * 100) / 100,
        confirmed: Math.round(activeBookings.filter(b => b.status === 'confirmed' || b.status === 'completed').reduce((a, b) => a + Number(b.totalPrice || 0), 0) * 100) / 100,
        pending: Math.round(activeBookings.filter(b => b.status === 'pending' || b.status === 'payment_pending').reduce((a, b) => a + Number(b.totalPrice || 0), 0) * 100) / 100,
        cancelledExcluded: Math.round(allBookings.filter(b => b.status === 'cancelled' || b.status === 'refunded').reduce((a, b) => a + Number(b.totalPrice || 0), 0) * 100) / 100,
        commissionActive: Math.round(totalCommission * 100) / 100,
        source: 'bookings (canceladas excluídas) — mesma fonte do ledger',
      };

      const recentSearches = await db.select().from(flightSearches).limit(500);

      const statusBreakdown: Record<string, number> = {};
      const ticketStatusBreakdown: Record<string, number> = {};
      allBookings.forEach(b => {
        const st = b.status || 'unknown';
        statusBreakdown[st] = (statusBreakdown[st] || 0) + 1;
        const ts = (b as any).ticketStatus || 'pending';
        ticketStatusBreakdown[ts] = (ticketStatusBreakdown[ts] || 0) + 1;
      });

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const last7Days = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const last30Days = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

      const todayBookings = activeBookings.filter(b => b.createdAt && new Date(b.createdAt) >= today);
      const week7Bookings = activeBookings.filter(b => b.createdAt && new Date(b.createdAt) >= last7Days);
      const month30Bookings = activeBookings.filter(b => b.createdAt && new Date(b.createdAt) >= last30Days);

      const revenueToday = todayBookings.reduce((a, b) => a + Number(b.totalPrice || 0), 0);
      const revenue7Days = week7Bookings.reduce((a, b) => a + Number(b.totalPrice || 0), 0);
      const revenue30Days = month30Bookings.reduce((a, b) => a + Number(b.totalPrice || 0), 0);

      const dailyRevenue: Array<{ date: string; revenue: number; bookings: number; commission: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const dayStart = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        const dayBookings = activeBookings.filter(b => {
          const d = b.createdAt ? new Date(b.createdAt) : null;
          return d && d >= dayStart && d < dayEnd;
        });
        dailyRevenue.push({
          date: dayStart.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          revenue: dayBookings.reduce((a, b) => a + Number(b.totalPrice || 0), 0),
          bookings: dayBookings.length,
          commission: dayBookings.reduce((a, b) => a + Number(b.commissionAmount || 0), 0),
        });
      }

      const topRoutes: Record<string, { count: number; revenue: number }> = {};
      activeBookings.forEach(b => {
        const fd = b.flightData as any;
        if (fd?.origin && fd?.destination) {
          const route = `${fd.origin}-${fd.destination}`;
          if (!topRoutes[route]) topRoutes[route] = { count: 0, revenue: 0 };
          topRoutes[route].count++;
          topRoutes[route].revenue += Number(b.totalPrice || 0);
        }
      });
      const topRoutesArr = Object.entries(topRoutes)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5)
        .map(([route, data]) => ({ route, ...data }));

      const pendingPayments = allBookings.filter(b => b.status === 'pending' || b.status === 'payment_pending').length;
      const confirmedBookings = allBookings.filter(b => b.status === 'confirmed' || b.status === 'completed').length;
      const cancelledBookings = allBookings.filter(b => b.status === 'cancelled').length;

      const avgBookingValue = activeBookings.length > 0 ? Math.round(totalRevenue / activeBookings.length) : 0;

      const searchesToday = recentSearches.filter(s => s.lastSearchedAt && new Date(s.lastSearchedAt) >= today).length;

      res.json({
        totalBookings,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalCommission: Math.round(totalCommission * 100) / 100,
        finance,
        recentSearches: recentSearches.length,
        searchesToday,
        revenueToday: Math.round(revenueToday * 100) / 100,
        revenue7Days: Math.round(revenue7Days * 100) / 100,
        revenue30Days: Math.round(revenue30Days * 100) / 100,
        bookingsToday: todayBookings.length,
        bookings7Days: week7Bookings.length,
        bookings30Days: month30Bookings.length,
        statusBreakdown,
        ticketStatusBreakdown,
        dailyRevenue,
        topRoutes: topRoutesArr,
        pendingPayments,
        confirmedBookings,
        cancelledBookings,
        avgBookingValue,
      });
    } catch (error) {
      console.error("Admin stats error:", error);
      res.status(500).json({ error: "Failed to compute stats" });
    }
  });

  app.get('/api/admin/command-center', requireAdmin, async (_req, res) => {
    try {
      // Per-query isolation (2026-12-09): one failing source must not kill
      // the whole Command Center. Failed sources are named in
      // degradedSources and the UI labels those panels "indisponível" —
      // empty defaults are never presented as real zeros without the label.
      const sourceNames = [
        "bookings", "searches", "liveRequests", "activeLiveSessions",
        "inboxThreads", "unreadInbox", "escalations", "featuredDeals",
        "publishedPosts", "siteSettings",
      ] as const;
      const settled = await Promise.allSettled([
        db.select().from(bookings).orderBy(desc(bookings.createdAt)),
        db.select().from(flightSearches).limit(1000),
        storage.getLiveSessionRequests(),
        storage.getActiveLiveSessions(),
        storage.getAllInternalThreads(),
        storage.getUnreadCountForAdmin(),
        storage.getAllVoiceEscalations(),
        storage.getFeaturedDeals(),
        storage.getBlogPosts(),
        storage.getSiteSettings(),
      ]);
      const degradedSources: string[] = [];
      const pick = <T,>(index: number, fallback: T): T => {
        const result = settled[index];
        if (result.status === "fulfilled") return result.value as T;
        degradedSources.push(sourceNames[index]);
        console.error(`Admin command center source failed: ${sourceNames[index]}`, result.reason);
        return fallback;
      };
      const allBookings = pick<Awaited<ReturnType<typeof storage.getBookings>>>(0, []);
      const searchRows = pick<FlightSearch[]>(1, []);
      const liveRequests = pick<Awaited<ReturnType<typeof storage.getLiveSessionRequests>>>(2, []);
      const activeLiveSessions = pick<Awaited<ReturnType<typeof storage.getActiveLiveSessions>>>(3, []);
      const inboxThreads = pick<Awaited<ReturnType<typeof storage.getAllInternalThreads>>>(4, []);
      const unreadInboxCount = pick<number>(5, 0);
      const escalations = pick<Awaited<ReturnType<typeof storage.getAllVoiceEscalations>>>(6, []);
      const deals = pick<Awaited<ReturnType<typeof storage.getFeaturedDeals>>>(7, []);
      const publishedPosts = pick<Awaited<ReturnType<typeof storage.getBlogPosts>>>(8, []);
      const settings = pick<Awaited<ReturnType<typeof storage.getSiteSettings>>>(9, undefined);

      const numberValue = (value: unknown) => Number(value || 0);
      const normalizeRoute = (origin?: string | null, destination?: string | null) => {
        if (!origin || !destination) return null;
        return `${origin}`.trim().toUpperCase() + "-" + `${destination}`.trim().toUpperCase();
      };
      const describeRoute = (routeKey: string) => routeKey.replace("-", " → ");
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const last7Days = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const last30Days = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

      const todayBookings = allBookings.filter((booking) => booking.createdAt && new Date(booking.createdAt) >= today);
      const weekBookings = allBookings.filter((booking) => booking.createdAt && new Date(booking.createdAt) >= last7Days);
      const monthSearches = searchRows.filter((search) => search.lastSearchedAt && new Date(search.lastSearchedAt) >= last30Days);
      const todaySearches = searchRows.filter((search) => search.lastSearchedAt && new Date(search.lastSearchedAt) >= today);

      const revenueToday = todayBookings.reduce((sum, booking) => sum + numberValue(booking.totalPrice), 0);
      const revenue7Days = weekBookings.reduce((sum, booking) => sum + numberValue(booking.totalPrice), 0);
      const avgBookingValue = allBookings.length > 0
        ? Math.round((allBookings.reduce((sum, booking) => sum + numberValue(booking.totalPrice), 0) / allBookings.length) * 100) / 100
        : 0;

      const pendingBookings = allBookings.filter((booking) => ["pending", "payment_pending"].includes(booking.status || ""));
      const ticketIssueBookings = allBookings.filter((booking) =>
        ["failed", "cancelled", "schedule_changed"].includes((booking.ticketStatus || "").toLowerCase())
      );
      const confirmationBacklog = allBookings.filter((booking) =>
        ["confirmed", "completed"].includes(booking.status || "") && !booking.confirmationEmailSent
      );
      const atRiskRevenue = [...pendingBookings, ...ticketIssueBookings].reduce((sum, booking) => sum + numberValue(booking.totalPrice), 0);

      const routeDemand = new Map<string, {
        route: string;
        searches: number;
        bookings: number;
        revenue: number;
        isPromoted: boolean;
      }>();

      for (const search of monthSearches) {
        const routeKey = normalizeRoute(search.origin, search.destination);
        if (!routeKey) continue;
        const existing = routeDemand.get(routeKey) || {
          route: describeRoute(routeKey),
          searches: 0,
          bookings: 0,
          revenue: 0,
          isPromoted: false,
        };
        existing.searches += search.searchCount || 1;
        routeDemand.set(routeKey, existing);
      }

      for (const booking of allBookings) {
        const flightData = booking.flightData as any;
        const routeKey = normalizeRoute(flightData?.origin, flightData?.destination);
        if (!routeKey) continue;
        const existing = routeDemand.get(routeKey) || {
          route: describeRoute(routeKey),
          searches: 0,
          bookings: 0,
          revenue: 0,
          isPromoted: false,
        };
        existing.bookings += 1;
        existing.revenue += numberValue(booking.totalPrice);
        routeDemand.set(routeKey, existing);
      }

      const promotedRoutes = new Set(
        deals
          .filter((deal) => deal.isActive)
          .map((deal) => normalizeRoute(deal.origin, deal.destination))
          .filter((route): route is string => Boolean(route))
      );

      const demandRoutes = Array.from(routeDemand.entries())
        .map(([routeKey, entry]) => ({
          ...entry,
          routeKey,
          isPromoted: promotedRoutes.has(routeKey),
        }))
        .sort((left, right) => {
          const leftScore = (left.searches * 2) + left.bookings;
          const rightScore = (right.searches * 2) + right.bookings;
          return rightScore - leftScore;
        });

      const opportunityRoutes = demandRoutes.filter((route) => !route.isPromoted).slice(0, 5);

      const urgentBookings = allBookings
        .map((booking) => {
          const flightData = booking.flightData as any;
          const createdAt = booking.createdAt ? new Date(booking.createdAt) : null;
          const ageHours = createdAt ? Math.max(0, (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60)) : 0;
          const ticketStatus = (booking.ticketStatus || "pending").toLowerCase();
          let urgency = 0;
          let reason = "Needs review";

          if (ticketStatus === "failed") {
            urgency = 100;
            reason = "Ticketing failed";
          } else if (ticketStatus === "cancelled") {
            urgency = 95;
            reason = "Ticket cancelled";
          } else if (ticketStatus === "schedule_changed") {
            urgency = 88;
            reason = "Airline schedule changed";
          } else if (booking.status === "payment_pending") {
            urgency = 76;
            reason = "Payment follow-up needed";
          } else if (booking.status === "pending") {
            urgency = ageHours >= 12 ? 72 : 58;
            reason = ageHours >= 12 ? "Pending for more than 12h" : "Pending confirmation";
          } else if (["confirmed", "completed"].includes(booking.status || "") && !booking.confirmationEmailSent) {
            urgency = 52;
            reason = "Confirmation email still pending";
          }

          if (numberValue(booking.totalPrice) >= 1200) {
            urgency += 6;
          }

          return {
            id: booking.id,
            referenceCode: booking.referenceCode,
            contactEmail: booking.contactEmail,
            contactPhone: booking.contactPhone,
            route: normalizeRoute(flightData?.origin, flightData?.destination)
              ? describeRoute(normalizeRoute(flightData?.origin, flightData?.destination)!)
              : "Route pending",
            status: booking.status || "pending",
            ticketStatus: booking.ticketStatus || "pending",
            totalPrice: numberValue(booking.totalPrice),
            currency: booking.currency || "USD",
            urgency,
            reason,
            createdAt: booking.createdAt,
          };
        })
        .filter((booking) => booking.urgency >= 52)
        .sort((left, right) => right.urgency - left.urgency || right.totalPrice - left.totalPrice)
        .slice(0, 6);

      const openEscalations = escalations.filter((escalation) => escalation.status !== "resolved");
      const inboxPriorityThreads = inboxThreads
        .filter((thread) => thread.status === "open" || Number(thread.unreadCount || 0) > 0)
        .sort((left, right) => Number(right.unreadCount || 0) - Number(left.unreadCount || 0))
        .slice(0, 8)
        .map((thread) => ({
          id: thread.id,
          subject: thread.subject,
          status: thread.status,
          userName: (thread.userName || thread.userName || 'Unknown'),
          userEmail: thread.userEmail || null,
          unreadCount: Number(thread.unreadCount || 0),
          lastMessageAt: thread.lastMessageAt,
        }));

      const recentWins = allBookings
        .filter((booking) =>
          ["confirmed", "completed"].includes(booking.status || "") &&
          booking.createdAt &&
          new Date(booking.createdAt) >= last30Days
        )
        .sort((left, right) => numberValue(right.totalPrice) - numberValue(left.totalPrice))
        .slice(0, 4)
        .map((booking) => {
          const flightData = booking.flightData as any;
          const routeKey = normalizeRoute(flightData?.origin, flightData?.destination);
          return {
            id: booking.id,
            referenceCode: booking.referenceCode,
            contactEmail: booking.contactEmail,
            route: routeKey ? describeRoute(routeKey) : "Route pending",
            totalPrice: numberValue(booking.totalPrice),
            currency: booking.currency || "USD",
            createdAt: booking.createdAt,
          };
        });

      const recommendedActions: Array<{
        id: string;
        level: "critical" | "attention" | "growth";
        title: string;
        description: string;
        action: "open-live-chat" | "open-bookings" | "focus-inbox" | "open-settings";
        actionLabel: string;
      }> = [];

      if (liveRequests.length > 0) {
        recommendedActions.push({
          id: "live-queue",
          level: "critical",
          title: "Live help queue waiting",
          description: `${liveRequests.length} traveler${liveRequests.length === 1 ? "" : "s"} asked for a human agent right now.`,
          action: "open-live-chat",
          actionLabel: "Open live desk",
        });
      }

      if (urgentBookings.length > 0) {
        recommendedActions.push({
          id: "booking-risk",
          level: "critical",
          title: "Revenue rescue board is active",
          description: `${urgentBookings.length} booking${urgentBookings.length === 1 ? "" : "s"} need attention and $${atRiskRevenue.toFixed(2)} is exposed.`,
          action: "open-bookings",
          actionLabel: "Review bookings",
        });
      }

      if (unreadInboxCount > 0) {
        recommendedActions.push({
          id: "inbox-backlog",
          level: "attention",
          title: "Customers are waiting in inbox",
          description: `${unreadInboxCount} unread message${unreadInboxCount === 1 ? "" : "s"} need a response.`,
          action: "focus-inbox",
          actionLabel: "Reply now",
        });
      }

      if (opportunityRoutes.length > 0) {
        recommendedActions.push({
          id: "demand-gap",
          level: "growth",
          title: "Search demand is not promoted yet",
          description: `${opportunityRoutes[0].route} is getting attention without an active deal or dedicated push.`,
          action: "open-settings",
          actionLabel: "Open growth controls",
        });
      }

      const activeDealsCount = deals.filter((deal) => deal.isActive).length;
      const healthPenalty =
        (liveRequests.length * 12) +
        (openEscalations.length * 10) +
        (urgentBookings.length * 7) +
        Math.min(unreadInboxCount * 2, 12);
      const healthScore = Math.max(24, 100 - healthPenalty);
      const healthLevel = healthScore >= 82 ? "strong" : healthScore >= 62 ? "watch" : "critical";

      const shiftBriefLines = [
        `Mission status: ${healthLevel}.`,
        `Today there were ${todayBookings.length} booking${todayBookings.length === 1 ? "" : "s"} worth $${revenueToday.toFixed(2)} and ${todaySearches.length} search${todaySearches.length === 1 ? "" : "es"}.`,
        `${pendingBookings.length} pending booking${pendingBookings.length === 1 ? "" : "s"}, ${ticketIssueBookings.length} with ticket issues, ${liveRequests.length} live request${liveRequests.length === 1 ? "" : "s"}, ${openEscalations.length} open escalation${openEscalations.length === 1 ? "" : "s"}.`,
        `${unreadInboxCount} unread inbox message${unreadInboxCount === 1 ? "" : "s"} and ${activeLiveSessions.length} active live session${activeLiveSessions.length === 1 ? "" : "s"}.`,
        opportunityRoutes.length > 0
          ? `Growth gap: ${opportunityRoutes[0].route} is being searched but is not promoted yet.`
          : `Growth is covered by ${activeDealsCount} active deal${activeDealsCount === 1 ? "" : "s"} and ${publishedPosts.length} published guide post${publishedPosts.length === 1 ? "" : "s"}.`,
      ];

      res.json({
        generatedAt: now.toISOString(),
        health: {
          score: healthScore,
          level: healthLevel,
          headline: healthLevel === "strong"
            ? "Operation stable and ready to scale"
            : healthLevel === "watch"
              ? "Some queues need attention"
              : "Immediate service recovery recommended",
          summary: shiftBriefLines[1],
        },
        mission: {
          siteName: settings?.siteName && !/skyscanner/i.test(settings.siteName) ? settings.siteName : "Michel's Travel",
          testMode: settings?.testMode ?? true,
        },
        counters: {
          pendingBookings: pendingBookings.length,
          ticketIssues: ticketIssueBookings.length,
          confirmationBacklog: confirmationBacklog.length,
          liveRequests: liveRequests.length,
          activeLiveSessions: activeLiveSessions.length,
          openEscalations: openEscalations.length,
          unreadInboxMessages: unreadInboxCount,
          openInboxThreads: inboxPriorityThreads.length,
          activeDeals: activeDealsCount,
          publishedPosts: publishedPosts.length,
          todayBookings: todayBookings.length,
          todaySearches: todaySearches.length,
        },
        revenue: {
          today: Math.round(revenueToday * 100) / 100,
          last7Days: Math.round(revenue7Days * 100) / 100,
          atRisk: Math.round(atRiskRevenue * 100) / 100,
          avgBookingValue,
        },
        urgentBookings,
        liveRequests: liveRequests.slice(0, 6),
        activeLiveSessions: activeLiveSessions.slice(0, 6),
        inboxThreads: inboxPriorityThreads,
        escalations: openEscalations.slice(0, 6),
        opportunityRoutes,
        recentWins,
        recommendedActions,
        shiftBrief: shiftBriefLines.join(" "),
        degradedSources,
      });
    } catch (error) {
      // P0-1 (2026-12-11): nunca caixa de erro vazia. Devolve esqueleto
      // degradado rotulado; a UI mostra filas/atalhos e marca confirmar.
      console.error("Admin command center error:", error);
      res.json({
        generatedAt: new Date().toISOString(),
        degraded: true,
        health: { score: 0, level: "critical", headline: "Painel em modo degradado", summary: "A camada de operação não carregou agora. Use Jornadas e Espaço de Vendas; nenhum número foi estimado." },
        mission: { siteName: "Michels Travel", testMode: true },
        counters: { pendingBookings: 0, ticketIssues: 0, confirmationBacklog: 0, liveRequests: 0, activeLiveSessions: 0, openEscalations: 0, unreadInboxMessages: 0, openInboxThreads: 0, activeDeals: 0, publishedPosts: 0, todayBookings: 0, todaySearches: 0 },
        revenue: { today: 0, last7Days: 0, atRisk: 0, avgBookingValue: 0 },
        urgentBookings: [], liveRequests: [], activeLiveSessions: [], inboxThreads: [],
        escalations: [], opportunityRoutes: [], recentWins: [],
        recommendedActions: [
          { id: "open-bookings", level: "critical", title: "Ver reservas pendentes", description: "Jornadas continua acessível mesmo com o painel degradado.", action: "open-bookings", actionLabel: "Abrir Jornadas" },
          { id: "open-live", level: "attention", title: "Ver atendimento", description: "Espaço de Vendas continua acessível.", action: "open-live-chat", actionLabel: "Abrir Espaço de Vendas" },
        ],
        shiftBrief: "Painel degradado: fontes indisponíveis, números a confirmar.",
        degradedSources: ["command-center"],
      });
    }
  });

  // Lightweight system health snapshot (for admin "painel elétrico")
  app.get('/api/admin/system-health', requireAdmin, (_req, res) => {
    try {
      const mem = process.memoryUsage();
      const uptimeSec = process.uptime();
      const now = new Date().toISOString();
      res.json({
        timestamp: now,
        uptimeSec,
        nodeVersion: process.version,
        env: process.env.NODE_ENV || "development",
        memory: {
          rss: mem.rss,
          heapTotal: mem.heapTotal,
          heapUsed: mem.heapUsed,
          external: mem.external,
        },
      });
    } catch (error: any) {
      console.error("system-health error:", error?.message || error);
      res.status(500).json({ error: "Could not compute system health" });
    }
  });

  app.get('/api/admin/owner-desk', requireAdmin, async (_req, res) => {
    try {
      const snapshot = await buildOwnerDeskSnapshot();
      res.json(snapshot);
    } catch (error) {
      console.error("Owner desk error:", error);
      res.status(500).json({ error: "Failed to build owner desk" });
    }
  });

  // Get Admin Settings
  app.get('/api/admin/settings', requireAdmin, async (req, res) => {
    const settings = await storage.getSiteSettings();
    if (!settings) {
      return res.json({
        id: 0,
        siteName: "Michels Travel",
        commissionPercentage: "8.50",
        heroTitle: "Find Your Next Adventure",
        heroSubtitle: "Best prices on flights worldwide.",
        testMode: true,
        updatedAt: new Date(),
      });
    }
    res.json(settings);
  });

  // Update Admin Settings
  app.post('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      // Law 14: Strict validation of incoming settings
      const validatedData = insertSiteSettingsSchema.parse(req.body);
      const updated = await storage.upsertSiteSettings(validatedData);
      res.json(updated);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid settings data", details: error.errors });
      }
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  // Social Media AI Studio - Content Generation
  app.post('/api/admin/social/generate', requireAdmin, async (req, res) => {
    try {
      const { dealId, platform, tone } = req.body;
      const deals = await storage.getFeaturedDeals();
      const deal = deals.find(d => d.id === dealId);

      if (!deal) {
        return res.status(404).json({ error: "Deal not found" });
      }

      const prompt = `[SISTEMA DE MERCHANDISE ELITE - MICHELS TRAVEL]
      Aja como um Diretor de Arte e Copywriter de Luxo.
      Gere uma legenda magnética de marketing para ${platform} no tom ${tone}.
      
      DADOS REAIS DA API (DUFFEL):
      - Rota: ${deal.originCity} (${deal.origin}) para ${deal.destinationCity} (${deal.destination})
      - Tarifa: R$ ${deal.price} (Moeda: ${deal.currency})
      - Companhia: ${deal.airline}
      - Classe: ${deal.cabinClass || 'Economy Premium'}
      - Conexões: ${deal.stops === 0 ? 'Voo Direto' : deal.stops + ' paradas'}
      
      REQUISITOS:
      1. Use uma linguagem que evoque exclusividade, conforto e a "Experiência Midnight".
      2. Inclua uma CTA clara para o link da bio/whatsapp.
      3. Use emojis elegantes (não genéricos).
      4. Hashtags estratégicas: #MichelsTravel #ViagemDeLuxo #TravelConcierge.
      5. Formatação: Use quebras de linha para legibilidade premium.`;

      const { createServiceAiCompletionWithFallback } = await import('./services/serviceAi');
      const completion = await createServiceAiCompletionWithFallback({
        messages: [{ role: "user", content: prompt }],
      });

      res.json({ copy: completion });
    } catch (error: any) {
      console.error("Social AI Generation Error:", error);
      res.status(500).json({ error: "Failed to generate AI copy" });
    }
  });

  app.post('/api/admin/social/publish', requireAdmin, async (req, res) => {
    try {
      const { platform, copy, dealId, imageUrl } = req.body;
      
      // [LOGICA DE PUBLICAÇÃO REAL]
      // Aqui integraríamos com Facebook Graph API ou Instagram Content Publishing API.
      // Como estamos em ambiente de Concierge Seguro, faremos o roteamento para o log de merchandise.
      
      console.log(`[SOCIAL PUBLISH] Publicando no ${platform} para oferta ${dealId}`);
      
      // Simulando processamento de API externa
      await new Promise(r => setTimeout(r, 1500));

      res.json({ 
        success: true, 
        postId: `pub_${nanoid(10)}`,
        status: "scheduled",
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({ error: "Falha na publicação externa" });
    }
  });

  // Pre-flight check: validate both APIs are ready for target mode
  app.get('/api/admin/test-mode/preflight', requireAdmin, async (req, res) => {
    const targetTestMode = req.query.target === 'test';
    const { validateStripeKeysForMode } = await import('./stripeClient');

    const duffelReady = targetTestMode ? hasTestToken() : hasLiveToken();
    const stripeCheck = await validateStripeKeysForMode(targetTestMode);

    const issues: string[] = [];
    if (!duffelReady) {
      issues.push(targetTestMode 
        ? "Duffel: DUFFEL_API_TOKEN (test) not configured"
        : "Duffel: DUFFEL_LIVE_TOKEN (production) not configured");
    }
    if (!stripeCheck.valid) {
      issues.push(targetTestMode
        ? "Stripe: test keys not configured"
        : "Stripe: live keys not configured");
    }

    res.json({
      targetMode: targetTestMode ? 'test' : 'production',
      ready: issues.length === 0,
      duffelReady,
      stripeReady: stripeCheck.valid,
      issues,
    });
  });

  // Toggle Test Mode (with synchronized Duffel + Stripe switch)
  app.post('/api/admin/test-mode', requireAdmin, async (req, res) => {
    const { testMode, confirmed } = req.body;
    if (typeof testMode !== 'boolean') {
      return res.status(400).json({ error: "testMode must be a boolean" });
    }

    if (!confirmed) {
      return res.status(400).json({ error: "Confirmation required. Set confirmed: true to proceed." });
    }

    if (!testMode && !hasLiveToken()) {
      return res.status(400).json({ 
        error: "Cannot switch to production: DUFFEL_LIVE_TOKEN is not configured." 
      });
    }

    if (testMode && !hasTestToken()) {
      return res.status(400).json({ 
        error: "Cannot switch to test mode: DUFFEL_API_TOKEN is not configured." 
      });
    }

    const { validateStripeKeysForMode } = await import('./stripeClient');
    const stripeCheck = await validateStripeKeysForMode(testMode);
    if (!stripeCheck.valid) {
      return res.status(400).json({ 
        error: `Cannot switch mode: ${stripeCheck.error}` 
      });
    }

    const settings = await storage.getSiteSettings();
    const updated = await storage.upsertSiteSettings({
      ...(settings ? {
        siteName: settings.siteName || undefined,
        commissionPercentage: settings.commissionPercentage || undefined,
        heroTitle: settings.heroTitle || undefined,
        heroSubtitle: settings.heroSubtitle || undefined,
      } : {}),
      testMode,
    });

    setTestModeCache(testMode);
    clearReferenceDataCache();

    let stripeSynced = false;
    try {
      const { getStripeSync } = await import('./stripeClient');
      await getStripeSync();
      stripeSynced = true;
      console.log(`[MODE SWITCH] Stripe client re-initialized for ${testMode ? 'TEST' : 'LIVE'} mode`);
    } catch (stripeErr: any) {
      console.error(`[MODE SWITCH] Stripe re-initialization warning:`, stripeErr?.message);
    }

    const modeLabel = testMode ? 'TEST' : 'PRODUCTION';
    console.log(`[MODE SWITCH] Switched to ${modeLabel} mode. Duffel: ${activeTokenIsTest() ? 'test' : 'live'}, Stripe: ${stripeSynced ? (testMode ? 'test' : 'live') : 'error'}`);

    res.json({ 
      testMode: updated?.testMode ?? testMode, 
      activeTokenIsTest: activeTokenIsTest(),
      stripeSynced,
      message: testMode 
        ? "Test mode enabled - Duffel and Stripe using test keys" 
        : "Production mode enabled - Duffel and Stripe using live keys" 
    });
  });

  // Public: só o mínimo que a UI usa (auditoria 15/dez/2026) — nunca
  // stripeInit/liveAccount, erro de webhook nem flags de env.
  app.get('/api/test-mode', async (_req, res) => {
    let settings;
    try {
      settings = await storage.getSiteSettings();
    } catch (error) {
      console.error('[test-mode] getSiteSettings failed, defaulting to test mode:', error);
    }
    const testModeActive = settings?.testMode ?? true;
    setTestModeCache(testModeActive);
    res.json({ testMode: testModeActive, liveMode: !testModeActive });
  });

  // Detalhe de diagnóstico: só admin autenticado.
  app.get('/api/admin/test-mode/detail', requireAdmin, async (_req, res) => {
    let settings;
    try { settings = await storage.getSiteSettings(); } catch { /* detalhe degrada */ }
    const testModeActive = settings?.testMode ?? true;
    const stripeInit = (globalThis as { __stripeInitDiag?: unknown }).__stripeInitDiag ?? null;
    const envPresent = (name: string) => {
      const v = process.env[name];
      return Boolean(v && v !== "undefined" && v !== "null");
    };
    res.json({
      testMode: testModeActive,
      liveMode: !testModeActive,
      activeTokenIsTest: activeTokenIsTest(),
      hasLiveToken: hasLiveToken(),
      hasTestToken: hasTestToken(),
      stripeInit,
      env: {
        databaseUrl: envPresent("DATABASE_URL"),
        stripeTestSecretKey: envPresent("STRIPE_TEST_SECRET_KEY"),
        stripeTestPublishableKey: envPresent("STRIPE_TEST_PUBLISHABLE_KEY"),
        duffelApiToken: envPresent("DUFFEL_API_TOKEN"),
        appUrl: envPresent("APP_URL"),
      },
    });
  });

  // === PROVEDORES DE API (registro extensível, presidente 21/dez/2026) ===
  // Duffel permanece; Nuitee e outras companhias cadastráveis. Interruptor
  // liga/desliga + teste/produção por provedor; tarifas editáveis (agência)
  // x bloqueadas (provedor). Só nomes de env — valor de chave nunca trafega.
  app.get('/api/admin/providers', requireAdmin, async (_req, res) => {
    const { providerPanelView } = await import('./services/providerRegistry');
    res.json({ providers: await providerPanelView() });
  });

  app.put('/api/admin/providers', requireAdmin, async (req, res) => {
    const { saveProviderRegistry, providerPanelView } = await import('./services/providerRegistry');
    const result = await saveProviderRegistry(req.body?.providers);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ providers: await providerPanelView() });
  });

  // Nuitee atrás do gate (presidente 21/dez/2026 19:55): cliente programado,
  // sem chave sand_ no secret não liga e não vende. Status só p/ admin;
  // webhook fail-closed sem NUITEE_WEBHOOK_SECRET.
  app.get('/api/admin/providers/nuitee/status', requireAdmin, async (_req, res) => {
    const { gateForProvider } = await import('./services/providerRegistry');
    const gate = await gateForProvider('nuitee');
    const { NUITEE_WEBHOOK_PATH, NUITEE_WEBHOOK_EVENTS } = await import('./services/nuitee');
    res.json({ provider: 'nuitee', gate, clientReady: true, verticals: ['flights', 'hotels', 'experiences'], awaitingSandboxKey: gate.reason === 'missing_key' || gate.reason === 'provider_disabled', webhook: { path: NUITEE_WEBHOOK_PATH, events: NUITEE_WEBHOOK_EVENTS, secretConfigured: Boolean(process.env.NUITEE_WEBHOOK_SECRET), signingSecretConfigured: Boolean(process.env.NUITEE_WEBHOOK_SIGNING_SECRET) } });
  });

  // POST /api/webhooks/nuitee vive em server/index.ts (raw body p/ assinatura).

  // All Bookings
  app.get('/api/admin/bookings', requireAdmin, async (req, res) => {
    const allBookings = await db.select().from(bookings).orderBy(desc(bookings.createdAt));
    res.json(allBookings);
  });

  // === ADMIN AUTH (Password-based, separate from Replit Auth) ===

  const adminWebLoginAttempts = new Map<string, { count: number; lastAttempt: number }>();

  app.post('/api/admin/login', async (req, res) => {
    const { password } = req.body;
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";

    const attempts = adminWebLoginAttempts.get(clientIp);
    const LOCKOUT_TIME = 15 * 60 * 1000; // 15 minutes

    if (attempts && attempts.count >= 5) {
      const timeRemaining = Date.now() - attempts.lastAttempt;
      if (timeRemaining < LOCKOUT_TIME) {
        return res.status(429).json({ 
          error: "Too many login attempts. Try again in 15 minutes.",
          retryAfter: Math.ceil((LOCKOUT_TIME - timeRemaining) / 1000)
        });
      } else {
        // Reset attempts after lockout period has passed
        adminWebLoginAttempts.delete(clientIp);
      }
    }

    // Credencial só como hash (ADMIN_PASSWORD_HASH scrypt/bcrypt);
    // legado em texto puro compara em tempo constante até migrar.
    const auth = await verifyAdminPassword(password);
    if (!auth.ok) {
      if (auth.reason === "not_configured") {
        console.error("[admin-auth] credencial administrativa não configurada");
        return res.status(500).json({ error: "Login unavailable" });
      }
      const current = adminWebLoginAttempts.get(clientIp) || { count: 0, lastAttempt: 0 };
      adminWebLoginAttempts.set(clientIp, { count: current.count + 1, lastAttempt: Date.now() });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    adminWebLoginAttempts.delete(clientIp);

    // Sessão nova ao autenticar (anti-fixação).
    req.session.regenerate((regenErr) => {
      if (regenErr) {
        return res.status(500).json({ error: "Session error" });
      }
      (req.session as any).isAdmin = true;
      req.session.save((err) => {
        if (err) {
          return res.status(500).json({ error: "Session error" });
        }
        res.json({ success: true });
      });
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    (req.session as any).isAdmin = false;
    req.session.save((err) => {
      if (err) {
        return res.status(500).json({ error: "Session error" });
      }
      res.json({ success: true });
    });
  });

  app.get('/api/admin/check', (req, res) => {
    let isAdmin = !!(req.session as any)?.isAdmin;
    if (!isAdmin) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        try {
          const decoded = jwt.verify(authHeader.substring(7), JWT_SECRET) as { role: string };
          isAdmin = decoded.role === "admin";
        } catch {}
      }
    }
    res.json({ isAdmin });
  });

  const adminLoginAttempts = new Map<string, { count: number; lastAttempt: number }>();

  app.post('/api/admin-app/login', async (req, res) => {
    const { password } = req.body;
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";

    const attempts = adminLoginAttempts.get(clientIp);
    const LOCKOUT_TIME = 15 * 60 * 1000; // 15 minutes

    if (attempts && attempts.count >= 5) {
      const timeRemaining = Date.now() - attempts.lastAttempt;
      if (timeRemaining < LOCKOUT_TIME) {
        return res.status(429).json({ 
          error: "Too many login attempts. Try again in 15 minutes.",
          retryAfter: Math.ceil((LOCKOUT_TIME - timeRemaining) / 1000)
        });
      } else {
        // Reset attempts after lockout period has passed
        adminLoginAttempts.delete(clientIp);
      }
    }

    const auth = await verifyAdminPassword(password);
    if (!auth.ok) {
      if (auth.reason === "not_configured") {
        console.error("[admin-auth] credencial administrativa não configurada");
        return res.status(500).json({ error: "Login unavailable" });
      }
      const current = adminLoginAttempts.get(clientIp) || { count: 0, lastAttempt: 0 };
      adminLoginAttempts.set(clientIp, { count: current.count + 1, lastAttempt: Date.now() });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    adminLoginAttempts.delete(clientIp);

    const token = jwt.sign({ role: "admin", iat: Math.floor(Date.now() / 1000) }, JWT_SECRET, { expiresIn: JWT_EXPIRY });
    res.json({ token });
  });

  app.get('/api/admin-app/me', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ authenticated: false });
    }
    try {
      const decoded = jwt.verify(authHeader.substring(7), JWT_SECRET) as { role: string; iat: number; exp: number };
      if (decoded.role === "admin") {
        return res.json({ authenticated: true, expiresAt: decoded.exp * 1000 });
      }
    } catch {}
    return res.status(401).json({ authenticated: false });
  });

  // === BLOG ROUTES ===

  app.get('/api/blog', async (req, res) => {
    try {
      const language = req.query.language as string | undefined;
      const posts = await storage.getBlogPosts(language);
      res.json(posts);
    } catch (error) {
      console.error('Blog posts fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch blog posts' });
    }
  });

  app.get('/api/blog/:slug', async (req, res) => {
    try {
      const lang = req.query.lang as string | undefined;
      const post = await storage.getBlogPost(req.params.slug, lang);
      if (!post) {
        return res.status(404).json({ error: 'Post not found' });
      }
      res.json(post);
    } catch (error) {
      console.error('Blog post fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch blog post' });
    }
  });

  app.post('/api/admin/blog', requireAdmin, async (req, res) => {
    try {
      const post = await storage.createBlogPost(req.body);
      res.status(201).json(post);
    } catch (error) {
      console.error('Blog post creation error:', error);
      res.status(500).json({ error: 'Failed to create blog post' });
    }
  });

  const SITE_URL = "https://www.michelstravel.com";

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain');
    res.send(`User-agent: *
Allow: /
Disallow: /admin
Disallow: /atendimento
Disallow: /checkout/
Disallow: /profile
Disallow: /my-trips
Disallow: /book/
Disallow: /api/
Disallow: /live/
Disallow: /messages

Sitemap: ${SITE_URL}/sitemap.xml
`);
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      /* Correção QA 26/nov: sem banco (preview) o getBlogPosts estoura
         e o sitemap inteiro virava 500. Falha suave: sem posts, o
         sitemap sai só com as páginas estáticas (200). */
      const blogPosts = await storage.getBlogPosts().catch(() => []);
      const now = new Date().toISOString().split('T')[0];

      const staticPages = [
        { url: '/', priority: '1.0', changefreq: 'daily' },
        { url: '/about', priority: '0.8', changefreq: 'monthly' },
        { url: '/blog', priority: '0.7', changefreq: 'weekly' },
        { url: '/pacotes', priority: '0.8', changefreq: 'weekly' },
        { url: '/mia', priority: '0.8', changefreq: 'weekly' },
        { url: '/destinos', priority: '0.8', changefreq: 'weekly' },
        { url: '/cruzeiros', priority: '0.8', changefreq: 'weekly' },
        { url: '/universal', priority: '0.8', changefreq: 'weekly' },
        { url: '/hoteis', priority: '0.7', changefreq: 'weekly' },
        { url: '/experiencias', priority: '0.7', changefreq: 'weekly' },
        { url: '/senior', priority: '0.7', changefreq: 'monthly' },
        { url: '/help', priority: '0.7', changefreq: 'monthly' },
        { url: '/seguranca', priority: '0.6', changefreq: 'monthly' },
        { url: '/terms', priority: '0.3', changefreq: 'yearly' },
        { url: '/privacy', priority: '0.3', changefreq: 'yearly' },
      ];

      let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
`;

      for (const page of staticPages) {
        xml += `  <url>
    <loc>${SITE_URL}${page.url}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>
`;
      }

      if (blogPosts && blogPosts.length > 0) {
        for (const post of blogPosts) {
          const lastmod = post.createdAt
            ? new Date(post.createdAt as unknown as string).toISOString().split('T')[0]
            : now;
          xml += `  <url>
    <loc>${SITE_URL}/blog/${post.slug}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
`;
        }
      }

      xml += `</urlset>`;
      res.type('application/xml');
      res.send(xml);
    } catch (error) {
      console.error('Sitemap generation error:', error);
      res.status(500).send('Error generating sitemap');
    }
  });

  // === AI CHATBOT ROUTES ===

  const chatbotAi = getServiceAiClient();
  const chatbotAiStatus = getServiceAiStatus();

  const writeChatEvent = (res: Response, payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    if (typeof (res as any).flush === "function") {
      (res as any).flush();
    }
  };

  const getConversationLanguage = async (sessionId: string) => {
    const [conversation] = await db
      .select({ language: conversations.language })
      .from(conversations)
      .where(eq(conversations.id, sessionId))
      .limit(1);

    return normalizeChatLanguage(conversation?.language);
  };

  const markConversationEscalated = async (sessionId: string) => {
    try {
    await db
      .update(conversations)
      .set({ escalated: true, escalatedAt: new Date() })
      .where(eq(conversations.id, sessionId));

    const allMsgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, sessionId))
      .orderBy(messages.createdAt);

    const chatLog = allMsgs.map((message) => `[${message.role}]: ${message.content}`).join("\n\n");
    sendChatEscalationEmail(sessionId, chatLog).catch((err) =>
      console.error("Failed to send escalation email:", err),
    );
    } catch { /* sem banco: escalonamento só no stream */ }
  };

  const CHATBOT_SYSTEM_PROMPT = buildMichelSystemPrompt("support");

  const AGENT_TOOLS: any[] = [
    {
      type: "function",
      function: {
        name: "search_flights",
        description: "Search flights when the customer provides origin, destination, and date.",
        parameters: {
          type: "object",
          properties: {
            origin: { type: "string", description: "3-letter origin airport code, for example EWR" },
            destination: { type: "string", description: "3-letter destination airport code, for example MCO" },
            date: { type: "string", description: "Departure date in YYYY-MM-DD format" },
            returnDate: { type: "string", description: "Return date in YYYY-MM-DD format, when round-trip" },
            adults: { type: "string", description: "Number of adults" },
            cabinClass: {
              type: "string",
              enum: ["economy", "premium_economy", "business", "first"],
              description: "Cabin class",
            },
          },
          required: ["origin", "destination", "date"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "lookup_booking",
        description: "Look up a customer booking by reference code and email.",
        parameters: {
          type: "object",
          properties: {
            reference: {
              type: "string",
              description: "Booking reference code that starts with MT-",
            },
            email: {
              type: "string",
              description: "Email address used during booking",
            },
          },
          required: ["reference", "email"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "fill_booking_form",
        description: "Prefill the booking form with passenger and contact information when the customer is already on a /book/... page and explicitly asks for help filling the form.",
        parameters: {
          type: "object",
          properties: {
            contactEmail: { type: "string", description: "Contact email for the reservation" },
            contactPhone: { type: "string", description: "Contact phone for the reservation" },
            passengers: {
              type: "array",
              description: "Passenger details to prefill into the booking form",
              items: {
                type: "object",
                properties: {
                  title: { type: "string", enum: ["mr", "mrs", "ms", "miss", "dr"] },
                  givenName: { type: "string" },
                  familyName: { type: "string" },
                  bornOn: { type: "string", description: "Date of birth in YYYY-MM-DD format" },
                  gender: { type: "string", enum: ["m", "f"] },
                  email: { type: "string" },
                  phoneNumber: { type: "string" },
                  documentType: { type: "string", enum: ["passport", "national_id", "drivers_license", "travel_document", "other"] },
                  documentNumber: { type: "string" },
                  documentExpiryDate: { type: "string", description: "Document expiry date in YYYY-MM-DD format" },
                  documentIssuingCountry: { type: "string" },
                  nationality: { type: "string" },
                },
                required: ["givenName", "familyName"],
              },
            },
          },
          required: ["passengers"],
        },
      },
    },
  ];

  type ChatbotRequestContext = {
    pathname?: string | null;
    search?: string | null;
    serviceMode?: string | null;
  };

  const AGENT_SYSTEM_PROMPT = buildMichelSystemPrompt("agent");

  const validPassengerTitles = new Set(["mr", "mrs", "ms", "miss", "dr"]);
  const validPassengerGenders = new Set(["m", "f"]);
  const validDocumentTypes = new Set(["passport", "national_id", "drivers_license", "travel_document", "other"]);

  const createChatHeaders = (res: Response) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
  };

  const finishChatResponse = (res: Response, escalated = false) => {
    writeChatEvent(res, { done: true, escalated });
    res.end();
  };

  const createCompletionWithFallback = async (options: Record<string, unknown>) => {
    const { model, fallbackModel, ...rest } = options as { model?: string | null; fallbackModel?: string | null } & Record<string, unknown>;
    const candidates = [model, fallbackModel].filter((candidate, index, all): candidate is string => Boolean(candidate) && all.indexOf(candidate) === index);
    let lastError: unknown = null;

    for (const candidate of candidates) {
      try {
        return await chatbotAi.client!.chat.completions.create({
          ...rest,
          model: candidate,
        } as any);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("No chatbot model configured");
  };

  const createStreamingCompletionWithFallback = async (options: Record<string, unknown>) => {
    const { model, fallbackModel, ...rest } = options as { model?: string | null; fallbackModel?: string | null } & Record<string, unknown>;
    const candidates = [model, fallbackModel].filter((candidate, index, all): candidate is string => Boolean(candidate) && all.indexOf(candidate) === index);
    let lastError: unknown = null;

    for (const candidate of candidates) {
      try {
        return await chatbotAi.client!.chat.completions.create({
          ...rest,
          model: candidate,
          stream: true,
        } as any);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("No chatbot model configured");
  };

  const buildContextPrompt = (context?: ChatbotRequestContext | null) => {
    const pathname = typeof context?.pathname === "string" ? context.pathname.trim() : "";
    const search = typeof context?.search === "string" ? context.search.trim() : "";
    const serviceMode = typeof context?.serviceMode === "string" ? context.serviceMode.trim() : "";

    if (!pathname && !search && !serviceMode) {
      return null;
    }

    const lines = ["CURRENT PAGE CONTEXT:"];

    if (pathname) lines.push(`- Pathname: ${pathname}`);
    if (search) lines.push(`- Query string: ${search}`);
    if (serviceMode) lines.push(`- Service mode: ${serviceMode}`);

    if (pathname.startsWith("/book/")) {
      lines.push("- The customer is already on the booking form.");
      lines.push("- You may use fill_booking_form if the customer explicitly asks for agent help and provides passenger/contact details.");
    } else if (pathname.startsWith("/search")) {
      lines.push("- The customer is on the flight results page.");
      lines.push("- Searching again is allowed if the customer wants better dates, airports, or cabin options.");
    } else {
      lines.push("- Keep your answer aligned with the current page when relevant.");
    }

    return lines.join("\n");
  };

  const buildChatHistory = (
    existingMessages: Array<{ role: string; content: string }>,
    systemPrompt: string,
    context?: ChatbotRequestContext | null,
  ) => {
    const history: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: systemPrompt },
    ];
    const contextPrompt = buildContextPrompt(context);
    if (contextPrompt) {
      history.push({ role: "system", content: contextPrompt });
    }
    history.push(
      ...existingMessages
        .filter((message) => message.role === "user" || message.role === "assistant")
        .map((message) => ({
          role: message.role as "user" | "assistant",
          content: message.content,
        })),
    );
    return history;
  };

  // Sem banco (preview): histórico efêmero em memória p/ MIA lembrar a
  // conversa (correção "na verdade somos três" mantém rota/datas).
  const miaEphemeralHistory = new Map<string, Array<{ role: string; content: string }>>();
  // MIA 2027 v2: estado semântico da viagem por sessão (update seletivo,
  // pergunta só o que falta, link /search validado). Ver miaSemantic.ts.
  const miaSemanticStates = new Map<string, MiaTripState>();
  const miaSemanticReplyFor = (sessionKey: string, content: string, language?: string | null): string | null => {
    // Preço DATADO do Banco Vivo / humano vencem (fluxo atual). Resposta
    // genérica do BV (sem número) não vence a viagem já dita por inteiro:
    // a camada semântica responde com resumo + link, zero redundância.
    const bv = miaBancoVivoReply(content, { language });
    if (bv && (/US\$/.test(bv) || bv.includes("350-1161"))) return null;
    const { decision } = miaSemanticTurn(content, miaSemanticStates.get(sessionKey) ?? null, {
      language: language === "en" || language === "es" ? language : "pt",
    });
    miaSemanticStates.set(sessionKey, decision.state);
    if (miaSemanticStates.size > 5000) miaSemanticStates.clear();
    return decision.reply;
  };
  const persistAssistantMessage = async (sessionId: string, content: string) => {
    const hist = miaEphemeralHistory.get(sessionId) || [];
    hist.push({ role: "assistant", content });
    miaEphemeralHistory.set(sessionId, hist.slice(-40));
    try {
      await db.insert(messages).values({
        conversationId: sessionId,
        role: "assistant",
        content,
      });
    } catch { /* sem banco: histórico efêmero acima */ }
  };

  const streamCompletionText = async (
    res: Response,
    stream: AsyncIterable<any>,
    isDisconnected: () => boolean,
  ) => {
    let fullResponse = "";

    // Buffer + filtro anti-preço-inventado (13/dez/2026): sentença com
    // R$/faixa inventada não pode vazar em stream pro cliente.
    for await (const chunk of stream) {
      if (isDisconnected()) break;
      const text = chunk.choices?.[0]?.delta?.content || "";
      if (!text) continue;
      fullResponse += text;
    }
    fullResponse = miaGuardProductRefusalOutput(miaGuardInventedPriceOutput(fullResponse));
    if (fullResponse && !isDisconnected()) writeChatEvent(res, { content: fullResponse, type: "text" });

    return fullResponse;
  };

  const normalizeIsoDate = (value: unknown) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
  };

  const normalizeText = (value: unknown) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed || undefined;
  };

  const buildPrefillPayload = (rawArgs: Record<string, unknown>) => {
    const contactEmail = normalizeText(rawArgs.contactEmail);
    const contactPhone = normalizeText(rawArgs.contactPhone);
    const passengers = Array.isArray(rawArgs.passengers)
      ? rawArgs.passengers
          .map((item) => {
            const rawPassenger = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
            const givenName = normalizeText(rawPassenger.givenName);
            const familyName = normalizeText(rawPassenger.familyName);
            if (!givenName || !familyName) return null;

            const title = normalizeText(rawPassenger.title)?.toLowerCase();
            const gender = normalizeText(rawPassenger.gender)?.toLowerCase();
            const documentType = normalizeText(rawPassenger.documentType)?.toLowerCase();

            return {
              title: title && validPassengerTitles.has(title) ? title : undefined,
              givenName,
              familyName,
              bornOn: normalizeIsoDate(rawPassenger.bornOn),
              gender: gender && validPassengerGenders.has(gender) ? gender : undefined,
              email: normalizeText(rawPassenger.email),
              phoneNumber: normalizeText(rawPassenger.phoneNumber),
              /* Tipo fora do pacote do país emissor não entra no
               * prefill (defeito 18/dez/2026: RG/CPF com emissor US). */
              documentType:
                documentType &&
                validDocumentTypes.has(documentType) &&
                isDocumentTypeValidForCountry(
                  documentType,
                  normalizeText(rawPassenger.documentIssuingCountry),
                )
                  ? documentType
                  : undefined,
              documentNumber: normalizeText(rawPassenger.documentNumber),
              documentExpiryDate: normalizeIsoDate(rawPassenger.documentExpiryDate),
              documentIssuingCountry: normalizeText(rawPassenger.documentIssuingCountry),
              nationality: normalizeText(rawPassenger.nationality),
            };
          })
          .filter(Boolean)
      : [];

    return {
      contactEmail,
      contactPhone,
      passengers,
    };
  };

  const buildPrefillConfirmation = (languageInput: string | null | undefined, passengerCount: number) => {
    const language = normalizeChatLanguage(languageInput);
    if (language === "en") {
      return passengerCount > 0
        ? `I filled the booking form with ${passengerCount} passenger${passengerCount === 1 ? "" : "s"}. Please review each field calmly before payment.`
        : "I updated the contact fields in the booking form. Please review everything before payment.";
    }
    if (language === "es") {
      return passengerCount > 0
        ? `Completé el formulario de reserva con ${passengerCount} pasajero${passengerCount === 1 ? "" : "s"}. Revise cada campo con calma antes del pago.`
        : "Actualicé los datos de contacto en el formulario de reserva. Revíselo todo antes del pago.";
    }
    return passengerCount > 0
      ? `Preenchi o formulário da reserva com ${passengerCount} passageiro${passengerCount === 1 ? "" : "s"}. Revise cada campo com calma antes do pagamento.`
      : "Atualizei os dados de contato no formulário da reserva. Revise tudo antes do pagamento.";
  };

  const buildPrefillUnavailableMessage = (languageInput: string | null | undefined) => {
    const language = normalizeChatLanguage(languageInput);
    if (language === "en") {
      return "To fill the reservation form automatically, open the booking page first and then ask me to help with the passenger details.";
    }
    if (language === "es") {
      return "Para completar el formulario de reserva automáticamente, abre primero la página de reserva y luego pídeme ayuda con los datos de los pasajeros.";
    }
    return "Para preencher o formulário da reserva automaticamente, abra primeiro a página de reserva e depois me peça ajuda com os dados dos passageiros.";
  };

  const buildMissingPrefillMessage = (languageInput: string | null | undefined) => {
    const language = normalizeChatLanguage(languageInput);
    if (language === "en") {
      return "I can fill the booking form once you send at least the passenger first and last name, plus contact email or phone if available.";
    }
    if (language === "es") {
      return "Puedo completar el formulario cuando envíes al menos el nombre y apellido del pasajero, además del correo o teléfono de contacto si ya lo tienes.";
    }
    return "Posso preencher o formulário quando você enviar pelo menos nome e sobrenome do passageiro, além do e-mail ou telefone de contato se já tiver.";
  };

  const handleFlightSearchResult = async (
    res: Response,
    sessionId: string,
    languageInput: string | null | undefined,
    args: Record<string, unknown>,
  ) => {
    try {
      const origin = normalizeText(args.origin)?.toUpperCase();
      const destination = normalizeText(args.destination)?.toUpperCase();
      const date = normalizeIsoDate(args.date);

      if (!origin || !destination || !date) {
        const invalidMessage = buildSearchErrorMessage(languageInput);
        writeChatEvent(res, { content: invalidMessage, type: "text" });
        await persistAssistantMessage(sessionId, invalidMessage);
        return false;
      }

      const flights = await searchFlightOffers({
        origin,
        destination,
        date,
        returnDate: normalizeIsoDate(args.returnDate),
        adults: normalizeText(args.adults) || "1",
        passengers: normalizeText(args.adults) || "1",
        cabinClass: normalizeText(args.cabinClass) || "economy",
      } as any);

      const chatMarkupRate = await getCommissionRate();
      const topFlights = flights.slice(0, 5).map((flight) => ({
        id: flight.id,
        airline: flight.airline,
        flightNumber: flight.flightNumber,
        departureTime: flight.departureTime,
        arrivalTime: flight.arrivalTime,
        duration: flight.duration,
        price: parseFloat((flight.price * (1 + chatMarkupRate)).toFixed(2)),
        currency: flight.currency,
        stops: flight.stops,
        logoUrl: flight.logoUrl,
        originCode: flight.originCode || origin,
        destinationCode: flight.destinationCode || destination,
        originCity: flight.originCity,
        destinationCity: flight.destinationCity,
      }));

      writeChatEvent(res, { flights: topFlights, type: "flights" });
      const summary = buildAgentSearchSummary(languageInput, topFlights, origin, destination, date);
      writeChatEvent(res, { content: summary, type: "text" });
      await persistAssistantMessage(sessionId, `[AGENT: Searched ${origin}→${destination} on ${date}]
${summary}`);
      return false;
    } catch (error) {
      console.error("Flight search error in chatbot agent mode:", error);
      const errorMessage = buildSearchErrorMessage(languageInput);
      writeChatEvent(res, { content: errorMessage, type: "text" });
      await persistAssistantMessage(sessionId, errorMessage);
      return false;
    }
  };

  const handleBookingLookupResult = async (
    res: Response,
    sessionId: string,
    languageInput: string | null | undefined,
    args: Record<string, unknown>,
  ) => {
    const reference = normalizeText(args.reference)?.toUpperCase();
    const email = normalizeText(args.email)?.toLowerCase();

    if (!reference || !email) {
      const askMessage =
        normalizeChatLanguage(languageInput) === "en"
          ? "I need both the MT reference code and the booking email to find a reservation."
          : normalizeChatLanguage(languageInput) === "es"
            ? "Necesito el código MT y el correo de la reserva para encontrarla."
            : "Preciso do código MT e do e-mail da reserva para localizar o pedido.";
      writeChatEvent(res, { content: askMessage, type: "text" });
      await persistAssistantMessage(sessionId, askMessage);
      return false;
    }

    try {
      const booking = await storage.getBookingByReferenceAndEmail(reference, email);
      const summary = booking
        ? buildAgentLookupSummary(languageInput, {
            referenceCode: booking.referenceCode || reference,
            status: booking.status || "pending",
            ticketStatus: (booking as any).ticketStatus || null,
            airlineReference: (booking as any).duffelBookingReference || null,
            airline: (booking.flightData as any)?.airline || null,
            origin: (booking.flightData as any)?.origin || (booking.flightData as any)?.originCode || null,
            destination: (booking.flightData as any)?.destination || (booking.flightData as any)?.destinationCode || null,
            departureDate: (booking.flightData as any)?.departureTime || null,
            passengerCount: Array.isArray(booking.passengerDetails) ? booking.passengerDetails.length : 0,
          })
        : buildBookingNotFoundMessage(languageInput, reference);

      writeChatEvent(res, { content: summary, type: "text" });
      await persistAssistantMessage(sessionId, booking ? `[AGENT: Looked up booking ${reference}]
${summary}` : summary);
      return false;
    } catch (error) {
      console.error("Booking lookup error in chatbot agent mode:", error);
      const fallbackMessage =
        normalizeChatLanguage(languageInput) === "en"
          ? "I could not check the booking right now. Please try again in a moment."
          : normalizeChatLanguage(languageInput) === "es"
            ? "No pude consultar la reserva ahora mismo. Inténtalo de nuevo en un momento."
            : "Não consegui consultar a reserva agora. Tente novamente em instantes.";
      writeChatEvent(res, { content: fallbackMessage, type: "text" });
      await persistAssistantMessage(sessionId, fallbackMessage);
      return false;
    }
  };

  const handleBookingFormPrefill = async (
    res: Response,
    sessionId: string,
    languageInput: string | null | undefined,
    args: Record<string, unknown>,
    context?: ChatbotRequestContext | null,
  ) => {
    if (!context?.pathname?.startsWith("/book/")) {
      const unavailableMessage = buildPrefillUnavailableMessage(languageInput);
      writeChatEvent(res, { content: unavailableMessage, type: "text" });
      await persistAssistantMessage(sessionId, unavailableMessage);
      return false;
    }

    const payload = buildPrefillPayload(args);
    if (!payload.contactEmail && !payload.contactPhone && payload.passengers.length === 0) {
      const missingMessage = buildMissingPrefillMessage(languageInput);
      writeChatEvent(res, { content: missingMessage, type: "text" });
      await persistAssistantMessage(sessionId, missingMessage);
      return false;
    }

    writeChatEvent(res, {
      type: "action",
      action: {
        type: "prefill_booking_form",
        payload,
      },
    });

    const confirmation = buildPrefillConfirmation(languageInput, payload.passengers.length);
    writeChatEvent(res, { content: confirmation, type: "text" });
    await persistAssistantMessage(sessionId, `[AGENT: Prefilled booking form]
${confirmation}`);
    return false;
  };

  const handleAgentFallbackRequest = async (
    res: Response,
    sessionId: string,
    content: string,
    languageInput?: string | null,
    context?: ChatbotRequestContext | null,
    historyUserTexts: string[] = [],
  ) => {
    const action = parseAgentFallbackRequest(content, languageInput, historyUserTexts);

    if (action.type === "reply") {
      writeChatEvent(res, { content: action.message, type: "text" });
      await persistAssistantMessage(sessionId, action.message);
      finishChatResponse(res, false);
      return;
    }

    if (action.type === "escalate") {
      writeChatEvent(res, { content: action.message, type: "text" });
      await persistAssistantMessage(sessionId, action.message);
      await markConversationEscalated(sessionId);
      finishChatResponse(res, true);
      return;
    }

    if (action.type === "lookup_booking") {
      await handleBookingLookupResult(res, sessionId, languageInput, action.args);
      finishChatResponse(res, false);
      return;
    }

    if (action.type === "search_flights") {
      await handleFlightSearchResult(res, sessionId, languageInput, action.args);
      finishChatResponse(res, false);
      return;
    }

    const fallbackMessage = buildServiceAiFallback(content, languageInput, context).message;
    writeChatEvent(res, { content: fallbackMessage, type: "text" });
    await persistAssistantMessage(sessionId, fallbackMessage);
    finishChatResponse(res, false);
  };

  app.get('/api/chatbot/status', (req, res) => {
    if (!canSeeInternalDetail(req)) return res.json({ ok: true, available: Boolean((chatbotAiStatus as any)?.available) });
    res.json({ ...chatbotAiStatus, ...miaEngineStatus() });
  });

  // MIA Fase 2 (preview 14/dez/2026): camada ligada e testável.
  app.get('/api/mia/fase2/status', (req, res) => {
    // Público em produção: mínimo, sem códigos internos/entradas BV.
    // Painel (preview/admin) continua recebendo o detalhe completo.
    if (!canSeeInternalDetail(req)) return res.json({ ok: true, fase: 2 });
    res.json(miaFase2Status(MIA_KB_ENTRIES as any));
  });
  app.post('/api/mia/fase2/memory', (req, res) => {
    const { memory, patch } = req.body ?? {};
    if (!memory || typeof memory !== 'object') return res.status(400).json({ saved:false, reason:'invalid' });
    if (patch?.forget) return res.json({ saved:false, memory: miaMemoryForget(memory), reason:'forgotten' });
    const out = miaMemorySave(memory, patch ?? {});
    res.json(out);
  });
  app.post('/api/mia/fase2/dispatch-check', (req, res) => {
    const { destination, consent, email, phone } = req.body ?? {};
    const status = miaFase2Status(MIA_KB_ENTRIES as any);
    const entry = status.bancoVivo.entries.find(e => e.title.toLowerCase().includes(String(destination||'').toLowerCase()));
    if (!entry) return res.json({ eligible:false, reason:'destination_mismatch' });
    const out = miaDispatchEligible(
      { email: email||undefined, phone: phone||undefined, destination: entry.title, consent: !!consent },
      { destination: entry.title, priceUsd: entry.priceUsd ?? undefined, verifiedAt: entry.verifiedAt ?? undefined, internalLink: entry.internalLink ?? undefined },
      new Set());
    res.json({ ...out, entryState: entry.state, provider:'pending_provider' });
  });

  app.post('/api/senior/chat', async (req, res) => {
    try {
      const { currentStep, language, state, visitorId } = req.body ?? {};
      const rawTranscript = (req.body ?? {}).transcript;
      if (rawTranscript !== undefined && typeof rawTranscript !== "string") {
        return res.status(400).json({ error: "transcript must be a string" });
      }
      const transcript = typeof rawTranscript === "string" ? rawTranscript.slice(0, 4000) : "";
      const chatbotAi = getServiceAiStatus();
      if (!transcript.trim()) {
        const warm = language === "en"
          ? "I am MIA, right here with you. Tell me where you want to go and roughly when, in your own words, and we go one calm step at a time."
          : language === "es"
            ? "Soy MIA, estoy aquí con usted. Dígame a dónde quiere ir y más o menos cuándo, con sus palabras, y vamos paso a paso, sin prisa."
            : "Sou a MIA, estou aqui com você. Me conta pra onde quer ir e mais ou menos quando, do seu jeito, que a gente vai um passo de cada vez, sem pressa.";
        return res.json({ understood: false, response: warm, fields: {}, trip: { legs: [], openJaw: false }, needs: [] });
      }

      // MIA no Sênior (12/dez/2026): pergunta de preço/humano com match
      // forte responde direto da base de 64 entradas, como no /mia.
      const seniorText = String(transcript || "");
      let seniorBvReply: string | null = null;
      if (/\?|quanto|custa|pre[çc]o|valor|humano|vendedor|how much|price|cu[aá]nto|precio/i.test(seniorText)) {
        seniorBvReply = miaBancoVivoReply(seniorText, { language });
        // Datado/humano vence já; genérico espera a camada semântica.
        if (seniorBvReply && (/US\$/.test(seniorBvReply) || seniorBvReply.includes("350-1161")))
          return res.json({ understood: true, response: seniorBvReply, confirmation: seniorBvReply, fields: {}, needs: [] });
      }

      // MIA 2027 v2 no Sênior: viagem dita por inteiro não volta como
      // pergunta — resumo + link de busca; parcial pergunta só o que falta.
      const seniorSemantic = miaSemanticReplyFor(`senior:${visitorId || "anon"}`, seniorText, language);
      if (seniorSemantic) {
        const st = miaSemanticStates.get(`senior:${visitorId || "anon"}`);
        return res.json({
          understood: true, response: seniorSemantic, confirmation: seniorSemantic,
          fields: {
            origin: st?.origin?.airport ?? null, destination: st?.destination?.airport ?? null,
            departDate: st?.departDate ?? null, returnDate: st?.returnDate ?? null,
            tripType: st?.tripType ?? null, adults: st?.adults ?? null,
            children: st?.children ?? 0, infants: st?.infants ?? 0,
          },
          needs: [],
        });
      }

      if (seniorBvReply) return res.json({ understood: true, response: seniorBvReply, confirmation: seniorBvReply, fields: {}, needs: [] });

      if (!chatbotAi.available) {
        // Fallback quente da MIA: nunca erro seco nem silêncio robótico.
        const warm = language === "en"
          ? "I am MIA, right here with you. Tell me where you want to go and roughly when, in your own words, and we go one calm step at a time."
          : language === "es"
            ? "Soy MIA, estoy aquí con usted. Dígame a dónde quiere ir y más o menos cuándo, con sus palabras, y vamos paso a paso, sin prisa."
            : "Sou a MIA, estou aqui com você. Me conta pra onde quer ir e mais ou menos quando, do seu jeito, que a gente vai um passo de cada vez, sem pressa.";
        return res.json({ understood: false, response: warm });
      }

      // 1. Tentar encontrar a sessão ativa para logar o áudio
      const session = visitorId ? await storage.getLiveSessionByVisitor(visitorId) : null;
      if (session) {
        await storage.createLiveSessionMessage({
          sessionId: session.id,
          role: "client_voice",
          content: transcript,
        });

        // 1b. Verificar se admin assumiu o controle (intervenção recente)
        const messages = await storage.getLiveSessionMessages(session.id);
        const blocks = await storage.getLiveSessionBlocks(session.id);
        
        const now = new Date().getTime();
        const cutoff = 5 * 60 * 1000; // 5 minutos
        
        const lastAdminMsg = messages.filter(m => m.role === 'admin' || m.role === 'mia_voice').pop(); // mia_voice manual counts too
        const lastVoicePrompt = blocks.filter(b => b.blockType === 'voice_prompt').pop();
        
        let adminActive = false;
        if (lastAdminMsg && (now - new Date(lastAdminMsg.createdAt!).getTime() < cutoff)) adminActive = true;
        if (lastVoicePrompt && (now - new Date((lastVoicePrompt as any).updatedAt!).getTime() < cutoff)) adminActive = true;
        
        if (adminActive) {
          console.log(`Sessão ${session.id} sob controle admin. IA em silêncio.`);
          return res.json({ understood: false, response: "" }); // Fica em silêncio se admin está ativo
        }
      }

      const systemPrompt = buildSeniorSystemPrompt(currentStep, state, language, `${MIA_GUARDRAILS}\n\n${miaKnowledgeContext(null)}`);

      const response = await createServiceAiCompletionWithFallback({
        model: chatbotAi.agentModel,
        fallbackModel: chatbotAi.fallbackModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: transcript }
        ],
        response_format: { type: "json_object" },
        max_tokens: 900,
      });

      const result = JSON.parse(response.choices[0].message.content || "{}");
      if (typeof result?.response === "string") result.response = miaGuardInventedPriceOutput(result.response);
      if (typeof result?.confirmation === "string") result.confirmation = miaGuardInventedPriceOutput(result.confirmation);
      // Guarda determinística (13/dez/2026): a IA não deriva data não
      // dita (ficar 4 dias ≠ dia 14). Dia de trecho que não aparece na
      // fala do cliente vira null — a MIA pergunta, nunca inventa.
      if (Array.isArray(result?.trip?.legs)) {
        const spoken = String(transcript || "");
        for (const leg of result.trip.legs) {
          if (leg && leg.day != null && !new RegExp(`\\b${leg.day}\\b`).test(spoken)) leg.day = null;
        }
      }

      // 2. Logar a resposta da IA
      if (session && result.response) {
        await storage.createLiveSessionMessage({
          sessionId: session.id,
          role: "mia_voice",
          content: result.response,
        });
      }

      // 3. Alerta de confusão (se habilitado no state ou inferido)
      if (session && result.understood === false) {
          // Incremento de confusão pode ser feito verificando as últimas mensagens
          const recentMsgs = await storage.getLiveSessionMessages(session.id);
          const failedCount = recentMsgs.slice(-5).filter(m => m.role === "mia_voice" && m.content.includes("could not understand") || m.content.length > 100).length; // simplificado
          
          if (failedCount >= 2) {
             await storage.createSeniorAlert({
                userId: session.visitorId || "anonymous",
                type: "confusion_detected",
                status: "pending",
                message: `O cliente parece confuso no passo: ${currentStep}. Transcrição: ${transcript}`,
             });
          }
      }

      res.json(result);
    } catch (error) {
      console.error('Senior AI chat failed:', error);
      const lang = (req.body ?? {}).language;
      const warm = lang === "en"
        ? "I am MIA, right here with you. I had a small hiccup — please tell me again where you want to go, and we continue calmly."
        : lang === "es"
          ? "Soy MIA, estoy aquí con usted. Tuve un pequeño tropiezo — dígame de nuevo a dónde quiere ir y seguimos con calma."
          : "Sou a MIA, estou aqui com você. Tive um pequeno tropeço — me conta de novo pra onde quer ir que a gente continua com calma.";
      res.json({ understood: false, response: warm, fields: {}, trip: { legs: [], openJaw: false }, needs: [] });
    }
  });

  const miaSessionLanguages = new Map<string, string>();
  app.post('/api/chatbot/session', async (req, res) => {
    const { visitorId, language } = req.body ?? {};
    try {
      const session = await createServiceAiSession({ visitorId, language });
      miaSessionLanguages.set(session.sessionId, normalizeChatLanguage(language));
      res.json(session);
    } catch {
      // Sem banco (preview): sessão efêmera — MIA conversa pelo motor, sem erro seco.
      const sessionId = `mia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      miaSessionLanguages.set(sessionId, normalizeChatLanguage(language));
      res.json({ sessionId, visitorId: visitorId || sessionId, ephemeral: true });
    }
  });

  const loadChatHistory = async (sessionId: string, content: string) => {
    try {
      await db.insert(messages).values({ conversationId: sessionId, role: "user", content });
      const existingMessages = await db.select().from(messages)
        .where(eq(messages.conversationId, sessionId))
        .orderBy(messages.createdAt);
      let sessionLanguage: string = miaSessionLanguages.get(sessionId) || "pt";
      try { sessionLanguage = await getConversationLanguage(sessionId); } catch { /* mantém mapa */ }
      return { existingMessages, sessionLanguage };
    } catch {
      const hist = miaEphemeralHistory.get(sessionId) || [];
      hist.push({ role: "user", content });
      miaEphemeralHistory.set(sessionId, hist.slice(-40));
      return {
        existingMessages: [...hist] as Array<{ role: string; content: string }>,
        sessionLanguage: miaSessionLanguages.get(sessionId) || "pt",
      };
    }
  };

  app.post('/api/chatbot/message', async (req, res) => {
    try {
      const { sessionId, content, context } = req.body ?? {};
      if (typeof sessionId !== "string" || !sessionId || typeof content !== "string" || !content.trim()) {
        return res.status(400).json({ error: "sessionId and content are required" });
      }

      if (!miaRateLimitOk(req.ip)) {
        createChatHeaders(res);
        writeChatEvent(res, { content: "Um instante — muitas mensagens seguidas. Me conta a viagem em frase inteira que eu sigo daqui.", type: "text" });
        finishChatResponse(res, false);
        return;
      }
      const { existingMessages, sessionLanguage } = await loadChatHistory(sessionId, content);

      // MIA 2027 v2: viagem dita (inteira ou parcial) responde da camada
      // semântica — resumo + link /search validado, ou só o que falta.
      const semanticReply = miaSemanticReplyFor(sessionId, content, sessionLanguage);
      if (semanticReply) {
        createChatHeaders(res);
        writeChatEvent(res, { content: semanticReply, type: "text" });
        await persistAssistantMessage(sessionId, semanticReply);
        finishChatResponse(res, false);
        return;
      }

      // Banco Vivo / humano: resposta determinística da base aprovada
      // (preço datado + link interno; WhatsApp uma vez só no humano).
      const bancoVivoReply = miaBancoVivoReply(content, { language: sessionLanguage });
      if (bancoVivoReply) {
        createChatHeaders(res);
        writeChatEvent(res, { content: bancoVivoReply, type: "text" });
        await persistAssistantMessage(sessionId, bancoVivoReply);
        finishChatResponse(res, false);
        return;
      }

      createChatHeaders(res);
      let clientDisconnected = false;
      req.on("close", () => { clientDisconnected = true; });

      if (!chatbotAi.client) {
        const fallback = buildServiceAiFallback(content, sessionLanguage, context as ChatbotRequestContext | undefined,
          existingMessages.filter((m) => m.role === "user").map((m) => m.content).slice(0, -1));
        writeChatEvent(res, { content: fallback.message, type: "text" });
        await persistAssistantMessage(sessionId, fallback.message);
        if (fallback.escalate) {
          await markConversationEscalated(sessionId);
        }
        finishChatResponse(res, fallback.escalate);
        return;
      }

      const chatHistory = buildServiceAiHistory(existingMessages, "support", context as ChatbotRequestContext | undefined, miaKnowledgeContext(null));

      try {
        const stream = await createServiceAiStreamingCompletionWithFallback({
          model: chatbotAi.primaryModel,
          fallbackModel: chatbotAi.fallbackModel,
          messages: chatHistory,
          max_tokens: 450,
        }) as unknown as AsyncIterable<any>;

        const fullResponse = await streamCompletionText(res, stream, () => clientDisconnected);
        const savedResponse = fullResponse.trim() || buildServiceAiFallback(content, sessionLanguage, context as ChatbotRequestContext | undefined).message;
        await persistAssistantMessage(sessionId, savedResponse);

        const shouldEscalate = savedResponse.startsWith("[ESCALATE]");
        if (shouldEscalate) {
          await markConversationEscalated(sessionId);
        }

        finishChatResponse(res, shouldEscalate);
      } catch (error) {
        console.error('Chatbot message error, using basic fallback:', error);
        const fallback = buildServiceAiFallback(content, sessionLanguage, context as ChatbotRequestContext | undefined,
          existingMessages.filter((m) => m.role === "user").map((m) => m.content).slice(0, -1));
        writeChatEvent(res, { content: fallback.message, type: "text" });
        await persistAssistantMessage(sessionId, fallback.message);
        if (fallback.escalate) {
          await markConversationEscalated(sessionId);
        }
        finishChatResponse(res, fallback.escalate);
      }
    } catch (error) {
      console.error('Chatbot message route failed:', error);
      if (res.headersSent) {
        writeChatEvent(res, { error: "Failed to process message" });
        res.end();
      } else {
        res.status(500).json({ error: "Failed to process message" });
      }
    }
  });

  app.post('/api/chatbot/agent-message', async (req, res) => {
    try {
      const { sessionId, content, context } = req.body ?? {};
      if (typeof sessionId !== "string" || !sessionId || typeof content !== "string" || !content.trim()) {
        return res.status(400).json({ error: "sessionId and content are required" });
      }

      if (!miaRateLimitOk(req.ip)) {
        createChatHeaders(res);
        writeChatEvent(res, { content: "Um instante — muitas mensagens seguidas. Me conta a viagem em frase inteira que eu sigo daqui.", type: "text" });
        finishChatResponse(res, false);
        return;
      }
      const { existingMessages, sessionLanguage } = await loadChatHistory(sessionId, content);

      // MIA 2027 v2: viagem dita (inteira ou parcial) responde da camada
      // semântica — resumo + link /search validado, ou só o que falta.
      const semanticReply = miaSemanticReplyFor(sessionId, content, sessionLanguage);
      if (semanticReply) {
        createChatHeaders(res);
        writeChatEvent(res, { content: semanticReply, type: "text" });
        await persistAssistantMessage(sessionId, semanticReply);
        finishChatResponse(res, false);
        return;
      }

      // Banco Vivo / humano: resposta determinística da base aprovada
      // (preço datado + link interno; WhatsApp uma vez só no humano).
      const bancoVivoReply = miaBancoVivoReply(content, { language: sessionLanguage });
      if (bancoVivoReply) {
        createChatHeaders(res);
        writeChatEvent(res, { content: bancoVivoReply, type: "text" });
        await persistAssistantMessage(sessionId, bancoVivoReply);
        finishChatResponse(res, false);
        return;
      }

      createChatHeaders(res);
      let clientDisconnected = false;
      req.on("close", () => { clientDisconnected = true; });

      if (!chatbotAi.client) {
        await handleAgentFallbackRequest(res, sessionId, content, sessionLanguage, context as ChatbotRequestContext | undefined,
          existingMessages.filter((m) => m.role === "user").map((m) => m.content).slice(0, -1));
        return;
      }

      let knowledgeBaseContext: string | null = null;
      try {
        const kbEntries = await storage.getKnowledgeBaseEntries();
        if (kbEntries.length) {
          knowledgeBaseContext = "Base de conhecimento oficial da agência (MIA 2027, aprovada pelo presidente). Responda conforme estas entradas; na dúvida, não invente:\n" +
            kbEntries.map((e: any) => `- [${e.category}] ${e.question}: ${e.answer}`).join("\n");
        }
      } catch { /* sem banco: base MIA 2027 embutida */ }
      knowledgeBaseContext = miaKnowledgeContext(knowledgeBaseContext);
      // Memória do cliente logado (presidente 21/dez/2026 09:11): a
      // memória já vive no perfil; a MIA busca, lê, exibe na tela
      // (/api/mia/memory) e usa aqui pra personalizar. Anônimo: nada.
      try {
        const memoryUserId = getRequestUserId((req as any).user);
        if (memoryUserId) {
          const [memoryProfile] = await db.select().from(customerProfiles)
            .where(eq(customerProfiles.userId, memoryUserId)).limit(1);
          const [memoryUser] = await db.select().from(users)
            .where(eq(users.id, memoryUserId)).limit(1);
          const memoryCtx = miaMemoryContext(
            buildMiaClientMemory(memoryProfile as any, memoryUser?.displayName),
          );
          if (memoryCtx) knowledgeBaseContext = `${knowledgeBaseContext}\n${memoryCtx}`;
        }
      } catch { /* sem perfil legível: conversa segue sem memória */ }
      const chatHistory = buildServiceAiHistory(existingMessages, "agent", context as ChatbotRequestContext | undefined, knowledgeBaseContext);

      try {
        const initialResponse = await createServiceAiCompletionWithFallback({
          model: chatbotAi.agentModel,
          fallbackModel: chatbotAi.fallbackModel,
          messages: chatHistory,
          tools: SERVICE_AI_AGENT_TOOLS,
          tool_choice: "auto",
          max_tokens: 512,
        });

        const choice = initialResponse.choices?.[0];
        const toolCall = choice?.message?.tool_calls?.[0] as any;

        if (toolCall?.function?.name === "search_flights") {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(toolCall.function.arguments || "{}");
          } catch {
            args = {};
          }
          await handleFlightSearchResult(res, sessionId, sessionLanguage, args);
          finishChatResponse(res, false);
          return;
        }

        if (toolCall?.function?.name === "lookup_booking") {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(toolCall.function.arguments || "{}");
          } catch {
            args = {};
          }
          await handleBookingLookupResult(res, sessionId, sessionLanguage, args);
          finishChatResponse(res, false);
          return;
        }

        if (toolCall?.function?.name === "fill_booking_form") {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(toolCall.function.arguments || "{}");
          } catch {
            args = {};
          }
          await handleBookingFormPrefill(res, sessionId, sessionLanguage, args, context as ChatbotRequestContext | undefined);
          finishChatResponse(res, false);
          return;
        }

        const textContent = choice?.message?.content?.trim() || buildServiceAiFallback(content, sessionLanguage, context as ChatbotRequestContext | undefined).message;
        if (!clientDisconnected) {
          writeChatEvent(res, { content: textContent, type: "text" });
        }
        await persistAssistantMessage(sessionId, textContent);

        const shouldEscalate = textContent.startsWith("[ESCALATE]");
        if (shouldEscalate) {
          await markConversationEscalated(sessionId);
        }

        finishChatResponse(res, shouldEscalate);
      } catch (error) {
        console.error('Agent message error, using local fallback:', error);
        await handleAgentFallbackRequest(res, sessionId, content, sessionLanguage, context as ChatbotRequestContext | undefined,
          existingMessages.filter((m) => m.role === "user").map((m) => m.content).slice(0, -1));
      }
    } catch (error) {
      console.error('Agent message route failed:', error);
      if (res.headersSent) {
        writeChatEvent(res, { error: "Failed to process agent message" });
        res.end();
      } else {
        res.status(500).json({ error: "Failed to process agent message" });
      }
    }
  });

  app.post('/api/chatbot/escalate', async (req, res) => {
    try {
      const { sessionId } = req.body;
      if (!sessionId) return res.status(400).json({ error: "Session ID required" });

      await db.update(conversations)
        .set({ escalated: true, escalatedAt: new Date() })
        .where(eq(conversations.id, sessionId));

      const allMsgs = await db.select().from(messages)
        .where(eq(messages.conversationId, sessionId))
        .orderBy(messages.createdAt);

      const { sendChatEscalationEmail } = await import("./services/emailService");
      const chatLog = allMsgs.map(m => `[${m.role}]: ${m.content}`).join("\n\n");
      sendChatEscalationEmail(sessionId, chatLog).catch((err: any) =>
        console.error("Failed to send escalation email:", err)
      );

      res.json({ success: true });
    } catch (error) {
      console.error('Chatbot escalation error:', error);
      res.status(500).json({ error: "Failed to escalate" });
    }
  });

  app.get('/api/admin/chatbot/escalations', requireAdmin, async (req, res) => {
    try {
      const escalated = await db.select().from(conversations)
        .where(eq(conversations.escalated, true))
        .orderBy(desc(conversations.escalatedAt));

      const escalationsWithMessages = await Promise.all(
        escalated.map(async (conv) => {
          const msgs = await db.select().from(messages)
            .where(eq(messages.conversationId, conv.id))
            .orderBy(messages.createdAt);
          return { ...conv, messages: msgs };
        })
      );

      res.json(escalationsWithMessages);
    } catch (error) {
      console.error('Admin escalations error:', error);
      res.status(500).json({ error: "Failed to fetch escalations" });
    }
  });

  app.post('/api/admin/chatbot/escalations/:id/resolve', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      await db.update(conversations)
        .set({ resolved: true })
        .where(eq(conversations.id, id));
      res.json({ success: true });
    } catch (error) {
      console.error('Resolve escalation error:', error);
      res.status(500).json({ error: "Failed to resolve escalation" });
    }
  });

  app.post('/api/admin/chatbot/conversations/:id/archive', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      await db.update(conversations).set({ resolved: true }).where(eq(conversations.id, id));
      res.json({ success: true, archived: true });
    } catch (error) {
      console.error('Archive conversation error:', error);
      res.status(500).json({ error: "Failed to archive conversation" });
    }
  });

  app.post('/api/admin/chatbot/reply', requireAdmin, async (req, res) => {
    try {
      const { conversationId, content } = req.body;
      if (!conversationId || !content) {
        return res.status(400).json({ error: "conversationId and content are required" });
      }

      await db.insert(messages).values({
        conversationId,
        role: "admin",
        content,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Admin reply error:', error);
      res.status(500).json({ error: "Failed to send reply" });
    }
  });

  app.get('/api/chatbot/poll/:sessionId', async (req, res) => {
    try {
      const sessionId = req.params.sessionId;
      const afterId = req.query.afterId as string || '';

      const newMessages = await db.select().from(messages)
        .where(
          and(
            eq(messages.conversationId, sessionId),
            eq(messages.role, "admin"),
            afterId ? gt(messages.id, afterId) : undefined
          )
        )
        .orderBy(messages.createdAt);

      res.json(newMessages);
    } catch (error) {
      console.error('Poll messages error:', error);
      res.status(500).json({ error: "Failed to poll messages" });
    }
  });

  app.get('/api/admin/chatbot/conversations', requireAdmin, async (req, res) => {
    try {
      const allConversations = await db.select().from(conversations)
        .orderBy(desc(conversations.createdAt));

      const convsWithMessages = await Promise.all(
        allConversations.map(async (conv) => {
          const msgs = await db.select().from(messages)
            .where(eq(messages.conversationId, conv.id))
            .orderBy(messages.createdAt);
          // P0-4: nome/canal/atividade p/ higiene da fila.
          const last = msgs[msgs.length - 1];
          const lastActivityAt = last?.createdAt || conv.createdAt;
          const ageDays = (Date.now() - new Date(lastActivityAt).getTime()) / 86400000;
          const hasUserMessage = msgs.some((m: any) => m.role === 'user');
          return {
            ...conv, messages: msgs,
            displayName: conv.title && !/^[0-9a-f-]{20,}$/i.test(conv.title) && conv.title !== 'Iniciando...' ? conv.title : 'Visitante do site',
            channel: 'site',
            lastMessageAt: lastActivityAt,
            lastPreview: last?.content || 'Sem mensagem do cliente',
            stale: !conv.escalated && !conv.resolved && (!hasUserMessage || ageDays > 7),
          };
        })
      );

      res.json(convsWithMessages);
    } catch (error) {
      console.error('Admin conversations error:', error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  app.get('/api/admin/chatbot/conversations/:id/messages', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const msgs = await db.select().from(messages)
        .where(eq(messages.conversationId, id))
        .orderBy(messages.createdAt);
      res.json(msgs);
    } catch (error) {
      console.error('Admin conversation messages error:', error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  // ============ INTERNAL MESSENGER ROUTES ============

  app.get('/api/messenger/threads', async (req, res) => {
    const userId = getRequestUserId(req.user);
    if (!userId) return res.status(401).json({ error: "Login required" });
    try {
      const threads = await storage.getInternalThreadsByUser(userId);
      res.json(threads);
    } catch (error) {
      console.error('Messenger threads error:', error);
      res.status(500).json({ error: "Failed to fetch threads" });
    }
  });

  app.post('/api/messenger/threads', async (req, res) => {
    const user = req.user as any;
    const userId = getRequestUserId(user);
    if (!userId) return res.status(401).json({ error: "Login required" });
    try {
      const { subject, message } = req.body;
      if (!subject?.trim() || !message?.trim()) return res.status(400).json({ error: "Subject and message required" });
      const thread = await storage.createInternalThread({ userId, subject: subject.trim(), status: "open" });
      const senderName = (user.displayName || "").trim() || user.email || "User";
      await storage.createInternalMessage({
        threadId: thread.id,
        senderRole: "user",
        senderName,
        content: message.trim(),
        readByAdmin: false,
        readByUser: true,
      });
      res.json(thread);
    } catch (error) {
      console.error('Messenger create thread error:', error);
      res.status(500).json({ error: "Failed to create thread" });
    }
  });

  app.get('/api/messenger/threads/:id/messages', async (req, res) => {
    const userId = getRequestUserId(req.user);
    if (!userId) return res.status(401).json({ error: "Login required" });
    try {
      const threadId = parseIdRouteParam(req.params.id);
      const thread = await storage.getInternalThread(threadId);
      if (!thread || thread.userId !== userId) return res.status(404).json({ error: "Thread not found" });
      await storage.markMessagesRead(threadId, "user");
      const msgs = await storage.getInternalMessages(threadId);
      res.json(msgs);
    } catch (error) {
      console.error('Messenger messages error:', error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post('/api/messenger/threads/:id/messages', async (req, res) => {
    const user = req.user as any;
    const userId = getRequestUserId(user);
    if (!userId) return res.status(401).json({ error: "Login required" });
    try {
      const threadId = parseIdRouteParam(req.params.id);
      const thread = await storage.getInternalThread(threadId);
      if (!thread || thread.userId !== userId) return res.status(404).json({ error: "Thread not found" });
      const { content } = req.body;
      if (!content?.trim()) return res.status(400).json({ error: "Message content required" });
      const senderName = (user.displayName || "").trim() || user.email || "User";
      const msg = await storage.createInternalMessage({
        threadId,
        senderRole: "user",
        senderName,
        content: content.trim(),
        readByAdmin: false,
        readByUser: true,
      });
      res.json(msg);
    } catch (error) {
      console.error('Messenger send message error:', error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  app.get('/api/messenger/unread', async (req, res) => {
    const userId = getRequestUserId(req.user);
    if (!userId) return res.json({ count: 0 });
    try {
      const count = await storage.getUnreadCountForUser(userId);
      res.json({ count });
    } catch {
      res.json({ count: 0 });
    }
  });

  // Admin messenger routes
  app.get('/api/admin/messenger/threads', requireAdmin, async (req, res) => {
    try {
      const threads = await storage.getAllInternalThreads();
      res.json(threads);
    } catch (error) {
      console.error('Admin messenger threads error:', error);
      res.status(500).json({ error: "Failed to fetch threads" });
    }
  });

  app.get('/api/admin/messenger/threads/:id/messages', requireAdmin, async (req, res) => {
    try {
      const threadId = parseIdRouteParam(req.params.id);
      await storage.markMessagesRead(threadId, "admin");
      const msgs = await storage.getInternalMessages(threadId);
      res.json(msgs);
    } catch (error) {
      console.error('Admin messenger messages error:', error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post('/api/admin/messenger/threads/:id/messages', requireAdmin, async (req, res) => {
    try {
      const threadId = parseIdRouteParam(req.params.id);
      const { content } = req.body;
      if (!content?.trim()) return res.status(400).json({ error: "Message content required" });
      const msg = await storage.createInternalMessage({
        threadId,
        senderRole: "admin",
        senderName: "Michels Travel",
        content: content.trim(),
        readByAdmin: true,
        readByUser: false,
      });
      res.json(msg);
    } catch (error) {
      console.error('Admin messenger send error:', error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  app.get('/api/admin/messenger/unread', requireAdmin, async (req, res) => {
    try {
      const count = await storage.getUnreadCountForAdmin();
      res.json({ count });
    } catch {
      res.json({ count: 0 });
    }
  });

  // ============ LIVE SESSION ROUTES ============

  // SSE connections map for real-time updates
  const liveSessionClients = new Map<string, Set<Response>>();

  function notifyLiveSessionClients(sessionId: string, event: string, data: any) {
    const clients = liveSessionClients.get(sessionId);
    if (clients) {
      const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      clients.forEach(client => {
        try { client.write(msg); } catch {}
      });
    }
  }

  // Client requests live help
  app.post('/api/live-sessions/request', async (req, res) => {
    try {
      const { visitorId, language, conversationId } = req.body;
      const serviceMode = req.body?.serviceMode === "senior" ? "senior" : "standard";
      const entryPoint = typeof req.body?.entryPoint === "string" && req.body.entryPoint.trim()
        ? req.body.entryPoint.trim().slice(0, 80)
        : "chatbot";
      const contextSnapshot =
        req.body?.contextSnapshot && typeof req.body.contextSnapshot === "object"
          ? req.body.contextSnapshot
          : null;
      if (!visitorId) return res.status(400).json({ error: "visitorId required" });

      const existing = await storage.getLiveSessionByVisitor(visitorId);
      if (existing && (existing.status === "requested" || existing.status === "active")) {
        const shouldUpgradeExisting =
          existing.serviceMode !== serviceMode ||
          existing.entryPoint !== entryPoint ||
          JSON.stringify(existing.contextSnapshot || null) !== JSON.stringify(contextSnapshot);

        if (!shouldUpgradeExisting) {
          return res.json(existing);
        }

        const updatedExisting = await storage.updateLiveSession(existing.id, {
          serviceMode,
          entryPoint,
          contextSnapshot,
          language: language || existing.language || "pt",
          conversationId: conversationId || existing.conversationId || null,
        });

        return res.json(updatedExisting || existing);
      }

      const accessToken = nanoid(32);
      const session = await storage.createLiveSession({
        accessToken,
        visitorId,
        language: language || "pt",
        serviceMode,
        entryPoint,
        contextSnapshot,
        conversationId: conversationId || null,
        status: "requested",
      });
      res.json(session);
    } catch (error) {
      console.error("Live session request error:", error);
      res.status(500).json({ error: "Failed to create session request" });
    }
  });

  // Client gets their session status and shared blocks (requires access token)
  app.get('/api/live-sessions/:id', async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const token = req.query.token as string;
      if (!token) return res.status(401).json({ error: "Access token required" });

      const session = await storage.getLiveSession(id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      if (session.accessToken !== token) return res.status(403).json({ error: "Invalid access token" });

      const blocks = await storage.getLiveSessionBlocks(id, true);
      const messages = await storage.getLiveSessionMessages(id);

      let referenceCode = null;
      if (session.bookingId) {
        const booking = await storage.getBooking(session.bookingId);
        if (booking) referenceCode = booking.referenceCode;
      }

      res.json({ session: { ...session, referenceCode }, blocks, messages });
    } catch (error) {
      console.error("Live session get error:", error);
      res.status(500).json({ error: "Failed to get session" });
    }
  });

  // Client SSE stream for real-time updates (requires access token)
  app.get('/api/live-sessions/:id/stream', async (req, res) => {
    const id = parseIdRouteParam(req.params.id);
    const token = req.query.token as string;
    if (!token) { res.status(401).json({ error: "Access token required" }); return; }
    const session = await storage.getLiveSession(id);
    if (!session || session.accessToken !== token) { res.status(403).json({ error: "Invalid access token" }); return; }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`event: connected\ndata: {"sessionId":${id}}\n\n`);

    if (!liveSessionClients.has(id)) {
      liveSessionClients.set(id, new Set());
    }
    liveSessionClients.get(id)!.add(res);

    req.on('close', () => {
      liveSessionClients.get(id)?.delete(res);
      if (liveSessionClients.get(id)?.size === 0) {
        liveSessionClients.delete(id);
      }
    });
  });

  // Client sends chat message (requires access token)
  app.post('/api/live-sessions/:id/messages', async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const { content, role, token } = req.body;
      if (!content) return res.status(400).json({ error: "content required" });
      if (!token) return res.status(401).json({ error: "Access token required" });
      const session = await storage.getLiveSession(id);
      if (!session || session.accessToken !== token) return res.status(403).json({ error: "Invalid access token" });

      const msg = await storage.createLiveSessionMessage({
        sessionId: id,
        role: role || "client",
        content,
      });
      notifyLiveSessionClients(id, "message", msg);
      // MIA NAS SESSÕES (ordem do presidente, 18/dez/2026): o bot da
      // sessão É a MIA — mesma identidade/cérebro/fiscal do /mia
      // (semântica -> Banco Vivo datado -> fallback), não um robô à
      // parte esperando humano. Se um humano (admin) já entrou na
      // sessão, a MIA recua p/ não falar por cima. Nunca fecha/cobra.
      if ((role || "client") === "client" && (session.status === "requested" || session.status === "active")) {
        try {
          const prior = await storage.getLiveSessionMessages(id).catch(() => []);
          const humanIn = prior.some((m: any) => m.role === "admin");
          if (!humanIn) {
            const lang = normalizeChatLanguage(session.language);
            const reply =
              miaSemanticReplyFor(`live-${id}`, content, lang) ||
              miaBancoVivoReply(content, { language: lang }) ||
              buildServiceAiFallback(content, lang).message;
            if (reply) {
              const miaMsg = await storage.createLiveSessionMessage({
                sessionId: id, role: "mia", content: reply,
              });
              notifyLiveSessionClients(id, "message", miaMsg);
            }
          }
        } catch (err) {
          console.error("MIA live session reply failed (mensagem do cliente salva):", err);
        }
      }
      res.json(msg);
    } catch (error) {
      console.error("Live session message error:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  // Client checks session by visitor ID
  app.get('/api/live-sessions/by-visitor/:visitorId', async (req, res) => {
    try {
      const session = await storage.getLiveSessionByVisitor(req.params.visitorId);
      if (!session) return res.json({ session: null });
      res.json({ session });
    } catch (error) {
      res.status(500).json({ error: "Failed to check session" });
    }
  });

  app.get('/api/live-sessions/visitor/:visitorId/blocks', async (req, res) => {
    try {
      const { visitorId } = req.params;
      const { sharedOnly } = req.query;
      const session = await storage.getLiveSessionByVisitor(visitorId);
      if (!session) return res.status(404).json({ error: "Session not found" });
      const blocks = await storage.getLiveSessionBlocks(session.id, sharedOnly === 'true');
      res.json(blocks);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch visitor blocks" });
    }
  });

  // ---- Admin live session routes (JWT auth) ----

  // Admin gets pending requests
  app.get('/api/live-sessions/admin/requests', requireAdmin, async (req, res) => {
    try {
      const requests = await storage.getLiveSessionRequests();
      res.json(requests);
    } catch (error) {
      res.status(500).json({ error: "Failed to get requests" });
    }
  });

  // Admin gets active sessions
  app.get('/api/live-sessions/admin/active', requireAdmin, async (req, res) => {
    try {
      const sessions = await storage.getActiveLiveSessions();
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to get active sessions" });
    }
  });

  // Admin searches flights for live session (uses existing Duffel search with markup)
  app.get('/api/live-sessions/admin/search-flights', requireAdmin, async (req, res) => {
    try {
      const params = req.query as any;
      if (params.tripType === 'multi-city' && params.legs) {
        try {
          const legs = JSON.parse(params.legs);
          if (!Array.isArray(legs) || legs.length < 2) {
            return res.status(400).json({ error: "Multi-city requires at least 2 legs" });
          }
          const searchParams = {
            ...params,
            legs,
            origin: legs[0].origin,
            destination: legs[0].destination,
            date: legs[0].date,
          };
          const flights = await searchFlightOffers(searchParams);
          const catalogedFlights = await catalogAvailableOffers(flights, { limit: 6 });
          const rate = await getCommissionRate();
          const markedUpFlights = applyMarkupToFlights(catalogedFlights, rate);
          return res.json(markedUpFlights);
        } catch (parseErr) {
          return res.status(400).json({ error: "Invalid legs format" });
        }
      }

      if (!params.origin || !params.destination || !params.date) {
        return res.status(400).json({ error: "origin, destination, date required" });
      }

      const flights = await searchFlightOffers(params);
      const catalogedFlights = await catalogAvailableOffers(flights, { limit: 50 });
      const rate = await getCommissionRate();
      const markedUpFlights = applyMarkupToFlights(catalogedFlights, rate);
      res.json(markedUpFlights);
    } catch (error) {
      console.error("Live session flight search error:", error);
      res.status(500).json({ error: "Flight search failed" });
    }
  });

  // Admin gets full session detail (all blocks, not just shared)
  app.get('/api/live-sessions/admin/:id', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.getLiveSession(id);
      if (!session) return res.status(404).json({ error: "Session not found" });

      const blocks = await storage.getLiveSessionBlocks(id, false);
      const messages = await storage.getLiveSessionMessages(id);

      let referenceCode = null;
      if (session.bookingId) {
        const booking = await storage.getBooking(session.bookingId);
        if (booking) referenceCode = booking.referenceCode;
      }

      res.json({ session: { ...session, referenceCode }, blocks, messages });
    } catch (error) {
      res.status(500).json({ error: "Failed to get session" });
    }
  });

  // Admin accepts a session request
  app.post('/api/live-sessions/admin/:id/accept', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.updateLiveSessionStatus(id, "active");
      if (!session) return res.status(404).json({ error: "Session not found" });
      notifyLiveSessionClients(id, "session_update", { status: "active" });
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to accept session" });
    }
  });

  // Admin closes a session
  app.post('/api/live-sessions/admin/:id/close', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.updateLiveSessionStatus(id, "closed");
      if (!session) return res.status(404).json({ error: "Session not found" });
      notifyLiveSessionClients(id, "session_update", { status: "closed" });
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to close session" });
    }
  });

  // Admin creates/updates a block
  app.post('/api/live-sessions/admin/:id/blocks', requireAdmin, async (req, res) => {
    try {
      const sessionId = parseIdRouteParam(req.params.id);
      const { blockType, payload, shared, sortOrder } = req.body;
      if (!blockType || !payload) return res.status(400).json({ error: "blockType and payload required" });

      const block = await storage.createLiveSessionBlock({
        sessionId,
        blockType,
        payload,
        shared: shared || false,
        sortOrder: sortOrder || 0,
      });
      if (block.shared) {
        notifyLiveSessionClients(sessionId, "block_update", block);
      }
      res.json(block);
    } catch (error) {
      res.status(500).json({ error: "Failed to create block" });
    }
  });

  // Admin toggles block visibility (share/unshare)
  app.patch('/api/live-sessions/admin/blocks/:blockId', requireAdmin, async (req, res) => {
    try {
      const blockId = parseIdRouteParam(req.params.blockId);
      const { shared, payload } = req.body;
      const updates: any = {};
      if (shared !== undefined) updates.shared = shared;
      if (payload !== undefined) updates.payload = payload;

      const block = await storage.updateLiveSessionBlock(blockId, updates);
      if (!block) return res.status(404).json({ error: "Block not found" });

      notifyLiveSessionClients(block.sessionId, (shared === false) ? "block_removed" : "block_update", block);
      res.json(block);
    } catch (error) {
      res.status(500).json({ error: "Failed to update block" });
    }
  });

  // Admin deletes a block
  app.delete('/api/live-sessions/admin/blocks/:blockId', requireAdmin, async (req, res) => {
    try {
      const blockId = parseIdRouteParam(req.params.blockId);
      await storage.deleteLiveSessionBlock(blockId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete block" });
    }
  });

  // Admin sends a chat message
  app.post('/api/live-sessions/admin/:id/messages', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const { content } = req.body;
      if (!content) return res.status(400).json({ error: "content required" });

      const msg = await storage.createLiveSessionMessage({
        sessionId: id,
        role: "admin",
        content,
      });
      notifyLiveSessionClients(id, "message", msg);
      res.json(msg);
    } catch (error) {
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  // ===== BOOKING DRAWER WORKFLOW =====

  // Admin approves a flight for booking (sets the offer to proceed with)
  app.post('/api/live-sessions/admin/:id/approve-flight', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const { offerId, flightData } = req.body;
      if (!offerId || !flightData) return res.status(400).json({ error: "offerId and flightData required" });

      const session = await storage.updateLiveSession(id, {
        approvedOfferId: offerId,
        approvedFlightData: flightData,
        bookingStatus: "approved",
      });
      if (!session) return res.status(404).json({ error: "Session not found" });

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: "approved",
        approvedFlightData: flightData,
      });
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to approve flight" });
    }
  });

  // Admin requests documents from customer
  app.post('/api/live-sessions/admin/:id/request-documents', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.updateLiveSession(id, {
        bookingStatus: "documents_requested",
      });
      if (!session) return res.status(404).json({ error: "Session not found" });

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: "documents_requested",
        approvedFlightData: session.approvedFlightData,
      });
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to request documents" });
    }
  });

  // Customer submits documents (name, email, phone, passenger info)
  app.post('/api/live-sessions/:id/submit-documents', async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const token = req.query.token as string;
      if (!token) return res.status(401).json({ error: "Access token required" });

      const session = await storage.getLiveSession(id);
      if (!session || session.accessToken !== token) return res.status(403).json({ error: "Invalid token" });
      if (session.bookingStatus !== "documents_requested") return res.status(400).json({ error: "Documents not requested" });

      const { customerName, customerEmail, customerPhone, passengers } = req.body;
      if (!customerName || !customerEmail || !passengers) {
        return res.status(400).json({ error: "Name, email and passenger details required" });
      }
      if (typeof customerName !== "string" || typeof customerEmail !== "string") {
        return res.status(400).json({ error: "Invalid field types" });
      }
      if (!customerEmail.includes("@")) {
        return res.status(400).json({ error: "Invalid email" });
      }
      if (!Array.isArray(passengers) || passengers.length === 0) {
        return res.status(400).json({ error: "At least one passenger required" });
      }
      for (const pax of passengers) {
        if (!pax.firstName || !pax.lastName || !pax.dateOfBirth) {
          return res.status(400).json({ error: "Each passenger must have firstName, lastName, dateOfBirth" });
        }
      }

      const updated = await storage.updateLiveSession(id, {
        customerName,
        customerEmail,
        customerPhone: customerPhone || null,
        submittedDocuments: { passengers },
        bookingStatus: "documents_submitted",
      });

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: "documents_submitted",
        customerName,
        customerEmail,
        customerPhone,
        submittedDocuments: { passengers },
      });
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to submit documents" });
    }
  });

  // Admin creates the booking on behalf of the customer
  app.post('/api/live-sessions/admin/:id/create-booking', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.getLiveSession(id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      if (session.bookingStatus !== "documents_submitted") {
        return res.status(400).json({ error: "Documents not yet submitted" });
      }

      const flightData = session.approvedFlightData as any;
      const docs = session.submittedDocuments as any;
      if (!flightData || !docs) return res.status(400).json({ error: "Missing flight or document data" });
      if (!session.customerEmail) {
        return res.status(400).json({ error: "Customer email is required before creating a booking" });
      }

      const referenceCode = `MT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

      const commissionRate = await getCommissionRate();
      const totalPrice = parseFloat(flightData.totalAmount || flightData.price || "0");
      const commissionAmount = totalPrice * (commissionRate / (1 + commissionRate));
      const basePrice = totalPrice - commissionAmount;

      const booking = await storage.createBooking({
        referenceCode,
        userId: null as any,
        status: "pending",
        flightData,
        passengerDetails: docs.passengers,
        totalPrice: totalPrice.toFixed(2),
        currency: flightData.currency || "USD",
        commissionAmount: commissionAmount.toFixed(2),
        contactEmail: session.customerEmail,
        contactPhone: session.customerPhone,
        stripePaymentIntentId: null,
        duffelOrderId: null as any,
      });

      await storage.updateLiveSession(id, {
        bookingId: booking.id,
        bookingStatus: "booking_created",
        submittedDocuments: buildRedactedDocumentPayload(docs.passengers),
      });

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: "booking_created",
        bookingId: booking.id,
        referenceCode,
      });
      res.json({ booking, referenceCode });
    } catch (error: any) {
      console.error("Create booking error:", error);
      res.status(500).json({ error: "Failed to create booking" });
    }
  });

  // Admin marks booking as payment pending (manual/external payment)
  app.post('/api/live-sessions/admin/:id/payment-status', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const { status } = req.body;
      if (!["payment_pending", "confirmed"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      const session = await storage.getLiveSession(id);
      if (!session) return res.status(404).json({ error: "Session not found" });

      await storage.updateLiveSession(id, { bookingStatus: status });

      if (status === "confirmed" && session.bookingId) {
        await storage.updateBooking(session.bookingId, { status: "confirmed" });

        // [TRAVEL INTELLIGENCE] Log detailed timeline and transaction
        const booking = await storage.getBooking(session.bookingId);
        if (booking) {
          await storage.createBookingLog({
            bookingId: booking.id,
            event: 'confirmed',
            message: 'Payment confirmed manually by admin'
          });

          await storage.createTransaction({
            bookingId: booking.id,
            type: 'payment',
            amount: booking.totalPrice.toString(),
            currency: booking.currency || 'USD',
            status: 'succeeded',
            metadata: { source: 'manual_admin_confirmation', liveSessionId: id }
          });
        }
      }

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: status,
      });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to update payment status" });
    }
  });

  app.post('/api/live-sessions/admin/:id/reset-booking', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const session = await storage.getLiveSession(id);
      if (!session) return res.status(404).json({ error: "Session not found" });

      await storage.updateLiveSession(id, {
        approvedOfferId: null,
        approvedFlightData: null,
        bookingStatus: null,
        customerName: null,
        customerEmail: null,
        customerPhone: null,
        submittedDocuments: null,
        bookingId: null,
      });

      notifyLiveSessionClients(id, "booking_update", {
        bookingStatus: null,
      });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to reset booking" });
    }
  });

  // Get booking status for client side
  app.get('/api/live-sessions/:id/booking-status', async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const token = req.query.token as string;
      if (!token) return res.status(401).json({ error: "Access token required" });

      const session = await storage.getLiveSession(id);
      if (!session || session.accessToken !== token) return res.status(403).json({ error: "Invalid token" });

      let referenceCode = null;
      if (session.bookingId) {
        const booking = await storage.getBooking(session.bookingId);
        if (booking) referenceCode = booking.referenceCode;
      }

      res.json({
        bookingStatus: session.bookingStatus,
        approvedFlightData: session.approvedFlightData,
        customerName: session.customerName,
        customerEmail: session.customerEmail,
        bookingId: session.bookingId,
        referenceCode,
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to get booking status" });
    }
  });

  // ======= HOTELS — Duffel Stays TEST flow (preview go-live review) =======
  // Fail-closed in the service: test token only, never live booking/payment.
  const staysHandler = (fn: (body: any) => Promise<any>, validate?: (b: any) => string | null) => async (req: any, res: any) => {
    const body = req.body ?? {};
    if (typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid request body", code: "invalid_query", mode: "test" });
    }
    const invalid = validate?.(body);
    if (invalid) return res.status(400).json({ error: invalid, code: "invalid_query", mode: "test" });
    try { res.json(await fn(body)); }
    catch (e: any) {
      // Nunca vazar mensagem/campo do provedor ao cliente.
      const missing = e?.code === "STAYS_TEST_TOKEN_MISSING";
      res.status(missing ? 503 : 502)
        .json({ error: missing ? "Hotel search is not available right now." : "Hotel search failed. Please try again.", code: missing ? "unavailable" : "provider_error", mode: "test" });
    }
  };
  const isIsoDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  app.post('/api/hotels/search', staysHandler(async (b) => {
    // P5: Nuitee ligada tem precedência p/ hotel (margin 8,5% já na tarifa).
    const { gateForProvider } = await import('./services/providerRegistry');
    const ng = await gateForProvider('nuitee');
    if (ng.canSell) {
      const { nuiteeHotelRates } = await import('./services/nuitee');
      const { normalizeNuiteeHotels } = await import('./services/nuiteeNormalize');
      const r = await nuiteeHotelRates({ checkin: b.checkIn, checkout: b.checkOut, currency: "USD", guestNationality: "US", occupancies: [{ adults: Math.min(8, Math.max(1, Number(b.adults) || 2)), rooms: Math.min(4, Math.max(1, Number(b.rooms) || 1)) }], latitude: Number(b.latitude), longitude: Number(b.longitude), radiusKm: Math.min(50, Math.max(1, Number(b.radiusKm) || 5)), includeHotelData: true, maxRatesPerHotel: 5 });
      if (r.status !== 'ok') { const e:any = new Error('unavailable'); e.code = r.code === 'missing_key' ? 'STAYS_TEST_TOKEN_MISSING' : 'PROVIDER_ERROR'; throw e; }
      return { mode: ng.mode, results: normalizeNuiteeHotels(r.data), checkoutMode: 'direct' };
    }
    const { staysSearch } = await import('./services/duffelStays');
    return staysSearch({
      checkIn: String(b.checkIn), checkOut: String(b.checkOut),
      rooms: Math.min(4, Math.max(1, Number(b.rooms) || 1)),
      adults: Math.min(8, Math.max(1, Number(b.adults) || 2)),
      latitude: Number(b.latitude), longitude: Number(b.longitude),
      radiusKm: Math.min(50, Math.max(1, Number(b.radiusKm) || 5)),
    });
  }, (b) => (!isIsoDate(b.checkIn) || !isIsoDate(b.checkOut) || b.checkOut <= b.checkIn
      ? "checkIn/checkOut must be valid dates with checkOut after checkIn"
      : !Number.isFinite(Number(b.latitude)) || Math.abs(Number(b.latitude)) > 90
        || !Number.isFinite(Number(b.longitude)) || Math.abs(Number(b.longitude)) > 180
        ? "latitude/longitude are required"
        : null)));
  app.post('/api/hotels/rates', staysHandler(async (b) => {
    const { staysRates } = await import('./services/duffelStays');
    return staysRates(String(b.searchResultId));
  }, (b) => (typeof b.searchResultId === "string" && b.searchResultId ? null : "searchResultId is required")));
  app.post('/api/hotels/quote', staysHandler(async (b) => {
    const { staysQuote } = await import('./services/duffelStays');
    return staysQuote(String(b.rateId));
  }, (b) => (typeof b.rateId === "string" && b.rateId ? null : "rateId is required")));
  app.post('/api/hotels/book', purchaseGate, sellerPurchaseGate(), staysHandler(async (b) => {
    const { staysBook } = await import('./services/duffelStays');
    return staysBook({
      quoteId: String(b.quoteId), email: String(b.email), phone: String(b.phone),
      guests: (b.guests ?? []).map((g: any) => ({
        givenName: String(g.givenName), familyName: String(g.familyName), bornOn: String(g.bornOn),
      })),
      specialRequests: b.specialRequests ? String(b.specialRequests) : undefined,
    });
  }, (b) => (typeof b.quoteId !== "string" || !b.quoteId ? "quoteId is required"
      : typeof b.email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(b.email) ? "a valid email is required"
      : !Array.isArray(b.guests) || b.guests.length === 0
        || b.guests.some((g: any) => !g || typeof g.givenName !== "string" || !g.givenName
          || typeof g.familyName !== "string" || !g.familyName || !isIsoDate(g.bornOn))
        ? "guests with givenName, familyName and bornOn are required"
        : null)));

  // ======= PUBLIC API - Zapier Flight Deals =======
  app.get('/api/public/flight-deals', async (_req, res) => {
    try {
      // Sem banco (preview): vitrine degrada p/ lista vazia 200 — a home
      // já tem fallback de pacotes; nunca 500 nem oferta inventada.
      // GET nunca escreve (22/dez/2026): a escrita disparada pela
      // leitura era uma das causas da oscilação da vitrine. Poucas
      // ofertas = resposta com poucas ofertas; a home completa com
      // o cartão fixo do Retiro e o fallback fail-closed.
      const deals = await getBalancedDeals().catch(() => []);

      const siteUrl = 'https://www.michelstravel.com';
      const markupRate = await getCommissionRate().catch(() => 0.085);

      // Manifesto de preço (vigia 21/dez/2026 10:03): oferta só sai
      // com base provada — rota, partida, fonte e verificação fresca
      // (≤36h). Automática: fonte é a busca ao vivo que precificou e
      // createdAt é a verificação. Manual sem fonte registrada não
      // tem lastro: fail-closed, não entra com número.
      const withBasis = deals.flatMap(deal => {
        let priceValue = deal.price ? parseFloat(deal.price) : 0;
        if (deal.isAutomatic) priceValue = parseFloat((priceValue * (1 + markupRate)).toFixed(2));
        const fare_basis = buildDealFareBasis({
          origin: deal.origin,
          destination: deal.destination,
          departureDate: deal.departureDate,
          returnDate: deal.returnDate,
          price: priceValue,
          currency: deal.currency || 'USD',
          // Automática sem lote auditável (batch_id) não tem lastro:
          // fail-closed, igual à manual sem fonte registrada.
          source: deal.isAutomatic && deal.batchId ? 'live-search' : null,
          verifiedAt: deal.createdAt,
        });
        return fare_basis ? [{ deal, fare_basis }] : [];
      });

      const formatted = withBasis.map(({ deal, fare_basis }) => {
        let priceValue = deal.price ? parseFloat(deal.price) : 0;
        
        // Apply markup to automatic deals (manual deals usually have final price, but we can verify)
        if (deal.isAutomatic) {
          priceValue = parseFloat((priceValue * (1 + markupRate)).toFixed(2));
        }

        // Fase 0 (A13): nunca exibir "Varia". Com ida e volta, a
        // duração é o nº de dias entre as datas; sem volta (só ida)
        // ou sem datas, null — o card esconde a linha sozinho.
        let durationDays: number | null = null;
        if (deal.departureDate && deal.returnDate) {
          const days = Math.round(
            (new Date(deal.returnDate).getTime() - new Date(deal.departureDate).getTime()) / 86400000,
          );
          if (days > 0) durationDays = days;
        }

        return {
          id: deal.id,
          origin: deal.origin,
          origin_city: deal.originCity || deal.origin,
          destination: deal.destination,
          destination_city: deal.destinationCity || deal.destination,
          departure_date: deal.departureDate || '',
          return_date: deal.returnDate || '',
          price: priceValue ? `${deal.currency || 'USD'} ${priceValue.toFixed(2)}` : '',
          price_value: priceValue,
          currency: deal.currency || 'USD',
          airline: deal.airline || '',
          cabin_class: deal.cabinClass || 'economy',
          stops: deal.stops ?? null,
          duration: deal.duration || '',
          duration_days: durationDays,
          imageUrl: deal.imageUrl || null,
          isAutomatic: deal.isAutomatic,
          headline: (deal.headline && !/garantid|guaranteed/i.test(deal.headline) ? deal.headline : null) || `${deal.originCity || deal.origin} → ${deal.destinationCity || deal.destination}`,
          // Auditoria 15/dez/2026: claim de garantia removido também
          // das linhas já gravadas; texto neutro existente do fallback.
          description: (deal.description && !/garantid|guaranteed/i.test(deal.description))
            ? deal.description
            : `Voos a partir de ${deal.currency || 'USD'} ${priceValue.toFixed(2)}.`,
          booking_url: `${siteUrl}/?origin=${deal.origin}&destination=${deal.destination}`,
          created_at: deal.createdAt,
          fare_basis,
        };
      });

      res.json({
        deals: formatted,
        count: formatted.length,
        site: siteUrl,
        generated_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Public flight deals error:', error);
      res.status(500).json({ error: 'Failed to fetch flight deals' });
    }
  });

  // ======= ADMIN - Featured Deals CRUD =======
  app.get('/api/admin/featured-deals', requireAdmin, async (_req, res) => {
    try {
      const deals = await storage.getFeaturedDeals();
      res.json(deals);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch deals' });
    }
  });

  app.post('/api/admin/featured-deals', requireAdmin, async (req, res) => {
    try {
      const parsed = insertFeaturedDealSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid data', details: parsed.error.flatten() });
      }
      const deal = await storage.createFeaturedDeal(parsed.data);
      res.json(deal);
    } catch (error: any) {
      console.error('Create deal error:', error);
      res.status(500).json({ error: 'Failed to create deal', message: error.message });
    }
  });

  app.patch('/api/admin/featured-deals/:id', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      const partial = insertFeaturedDealSchema.partial().safeParse(req.body);
      if (!partial.success) {
        return res.status(400).json({ error: 'Invalid data', details: partial.error.flatten() });
      }
      const deal = await storage.updateFeaturedDeal(id, partial.data);
      if (!deal) return res.status(404).json({ error: 'Deal not found' });
      res.json(deal);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update deal' });
    }
  });

  app.delete('/api/admin/featured-deals/:id', requireAdmin, async (req, res) => {
    try {
      const id = parseIdRouteParam(req.params.id);
      await storage.deleteFeaturedDeal(id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete deal' });
    }
  });

  // === SENIOR ALERTS API ===
  app.get('/api/senior-alerts', requireAdmin, async (req, res) => {
    try {
      const alerts = await db.select().from(seniorAlerts).orderBy(desc(seniorAlerts.createdAt)).limit(100);
      // Enriquecer com dados do passageiro e voo, se necessário
      res.json(alerts);
    } catch (error) {
      console.error('Erro ao buscar senior alerts:', error);
      res.status(500).json({ error: 'Erro ao buscar alertas sênior' });
    }
  });

  // === TRAVEL INTELLIGENCE ADMIN APIs ===
  
  // Knowledge Base
  app.get('/api/admin/knowledge-base', requireAdmin, async (_req, res) => {
    try {
      const items = await storage.getKnowledgeBaseEntries();
      res.json(items);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch knowledge base" });
    }
  });

  app.post('/api/admin/knowledge-base', requireAdmin, async (req, res) => {
    try {
      const entry = await storage.createKnowledgeBaseEntry(req.body);
      res.json(entry);
    } catch (error) {
      res.status(500).json({ error: "Failed to create knowledge entry" });
    }
  });

  app.delete('/api/admin/knowledge-base/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id as string;
      await storage.deleteKnowledgeBaseEntry(id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete knowledge entry" });
    }
  });

  // CRM - Customers
  app.get('/api/admin/customers', requireAdmin, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string || "100");
      const list = await storage.getCustomers(limit);
      res.json(list);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch customers" });
    }
  });

  app.post('/api/admin/customers', requireAdmin, async (req, res) => {
    try {
      const data = insertCustomerSchema.parse(req.body);
      const customer = await storage.createCustomer(data);
      res.status(201).json(customer);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid customer data", details: error.errors });
      }
      res.status(500).json({ error: "Failed to create customer" });
    }
  });

  app.patch('/api/admin/customers/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id as string;
      const { notes, tags } = req.body;
      const updated = await storage.updateCustomer(id, { notes, tags });
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update customer" });
    }
  });

  // Financial - Transactions
  app.get('/api/admin/transactions', requireAdmin, async (_req, res) => {
    try {
      const [list, allBookings] = await Promise.all([
        storage.getTransactions().catch(() => [] as any[]),
        db.select().from(bookings).catch(() => [] as any[]),
      ]);
      // P0-3: ledger e KPI leem a mesma fonte (reservas). Transação real
      // manda; reserva sem transação entra rotulada com seu status, para
      // os totais baterem em vez de ledger $0 contra KPI $154.
      const covered = new Set(list.map((t: any) => String(t.bookingId)));
      const derived = allBookings
        .filter((b: any) => !covered.has(String(b.id)))
        .map((b: any) => ({
          id: `reserva-${b.id}`,
          bookingId: b.id,
          amount: b.totalPrice,
          commissionAmount: b.commissionAmount,
          currency: b.currency || 'USD',
          status: b.status === 'confirmed' || b.status === 'completed' ? 'succeeded'
            : b.status === 'cancelled' || b.status === 'refunded' ? 'cancelled' : 'pending',
          source: 'reserva (sem transação registrada)',
          createdAt: b.createdAt,
        }));
      res.json([...list, ...derived].sort((a: any, b: any) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()));
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch transactions" });
    }
  });

  // Operational - Booking Logs
  app.get('/api/admin/bookings/:id/logs', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id as string;
      const logs = await storage.getBookingLogs(id);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch booking logs" });
    }
  });

}
