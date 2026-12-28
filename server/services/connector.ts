// Conector Michel's Travel — ligação preview (2026-12-15, ordem do presidente)
// API /api/connector/v1/* leitura apenas. Compra/pagamento só no checkout.
// Chaves: registros (hash+salt, nunca chave em claro) vêm de
// CONNECTOR_API_KEYS_JSON no ambiente do preview; sem isso, fail-closed
// (só /health responde). Textos ao cliente: placeholders [Marcos].
import type { Express, Request, Response } from "express";
import { handleConnector, type ConnectorDeps } from "./connectorRoutes";
import type { ApiKeyRecord } from "./connectorAuth";
import { storage } from "../storage";
import { db } from "../db";
import { conversations, messages } from "@shared/schema";
import { desc, eq } from "drizzle-orm";
import { searchFlights, ensureTestModeLoaded } from "./duffel";
import packagesData from "../../client/src/data/packages.json";
import { normalizeRetiroTerraSanta, withCalculatedNights } from "@shared/retiroTerraSanta";
import { isPriceManifestValid, packageManifestSubject } from "@shared/priceManifest";

function loadKeyRecords(): ApiKeyRecord[] {
  try {
    const raw = process.env.CONNECTOR_API_KEYS_JSON;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r) => r && typeof r.keyHash === "string" && typeof r.salt === "string" && Array.isArray(r.scopes),
    );
  } catch {
    return []; // fail-closed: registro ilegível = nenhuma chave válida
  }
}

// Frescor de pacote: mesmo gate da vitrine (client/src/lib/packages.ts):
// manifesto de preço por item válido e fresco (≤36h, hash confere).
// Sem manifesto ou hash quebrado = sem número (fail-closed, 22/dez/2026).
function priceFresh(pkg: any, now = new Date()): boolean {
  return isPriceManifestValid(
    pkg?.manifest,
    {
      subject: packageManifestSubject(pkg),
      price: pkg?.price?.amount,
      currency: pkg?.price?.currency,
    },
    now,
  );
}

function publicBooking(b: any) {
  // Só campos do dono; nada de pagamento/documento/fornecedor.
  return {
    code: b.referenceCode ?? null,
    destination: b.destination ?? null,
    departureDate: b.departureDate ?? null,
    returnDate: b.returnDate ?? null,
    status: b.status ?? null,
    ticketStatus: b.ticketStatus ?? null,
    totalPrice: b.totalPrice != null ? Number(b.totalPrice) : null,
    currency: b.currency ?? "USD",
    link: "/my-trips",
  };
}

const deps: ConnectorDeps = {
  listKeys: async () => loadKeyRecords(),
  mode: process.env.CONNECTOR_MODE === "live" ? "live" : "test",

  searchFlights: async (q) => {
    await ensureTestModeLoaded().catch(() => undefined);
    const origin = (q.get("origin") || "").toUpperCase();
    const destination = (q.get("destination") || "").toUpperCase();
    const date = q.get("depart") || q.get("date") || "";
    const returnDate = q.get("return") || q.get("returnDate") || undefined;
    const adults = q.get("adults") || "1";
    const link = `/search?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&date=${encodeURIComponent(date)}${returnDate ? `&returnDate=${encodeURIComponent(returnDate)}` : ""}&adults=${encodeURIComponent(adults)}`;
    if (!origin || !destination || !date) {
      return { status: "missing_params", required: ["origin", "destination", "depart"], link: "/search" };
    }
    const result: any = await searchFlights({
      origin, destination, date, returnDate, adults,
      passengers: adults, cabinClass: "economy",
    } as any);
    const offers = Array.isArray(result?.offers) ? result.offers.slice(0, 10) : [];
    return {
      status: result?.status ?? "unknown",
      searchedAt: new Date().toISOString(),
      link,
      offers: offers.map((o: any) => ({
        totalUsd: typeof o.price === "number" ? o.price : null,
        currency: o.currency ?? "USD",
        airline: o.airline ?? o.carrier ?? null,
        departureTime: o.departureTime ?? null,
        arrivalTime: o.arrivalTime ?? null,
        stops: o.stops ?? null,
        link,
      })),
    };
  },

  listPackages: async () => {
    const pkgs = normalizeRetiroTerraSanta((packagesData as any).packages as any[]).map(withCalculatedNights);
    return {
      link: "/pacotes",
      packages: pkgs.map((p) => {
        const fresh = priceFresh(p);
        return {
          id: p.id,
          destination: p.destination,
          destinationCode: p.destinationCode,
          dates: p.dates,
          nights: p.nights,
          travelers: p.travelers,
          hotel: p.hotel,
          // Preço só com verificação fresca; velho = sem número [Marcos: texto final]
          price: fresh ? p.price : null,
          priceStatus: fresh ? "verified" : "reconfirm",
          verifiedAt: p.verifiedAt ?? null,
          verifiedSource: p.verifiedSource ?? null,
          link: "/pacotes",
        };
      }),
    };
  },

  searchHotels: async (q) => {
    const lat = Number(q.get("latitude"));
    const lng = Number(q.get("longitude"));
    const checkIn = q.get("checkin") || q.get("checkIn") || "";
    const checkOut = q.get("checkout") || q.get("checkOut") || "";
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !checkIn || !checkOut) {
      // Sem coordenadas/datas não há preço honesto — devolve o caminho interno.
      return { status: "missing_params", required: ["latitude", "longitude", "checkin", "checkout"], link: "/hoteis" };
    }
    const { staysSearch } = await import("./duffelStays");
    const result: any = await staysSearch({
      checkIn, checkOut,
      rooms: Math.min(4, Math.max(1, Number(q.get("rooms")) || 1)),
      adults: Math.min(8, Math.max(1, Number(q.get("guests")) || 2)),
      latitude: lat, longitude: lng,
      radiusKm: Math.min(50, Math.max(1, Number(q.get("radiusKm")) || 5)),
    });
    return { searchedAt: new Date().toISOString(), link: "/hoteis", result };
  },

  listTrips: async (ownerId) => {
    try {
      const bookings = await storage.getBookings(ownerId);
      return { trips: bookings.map(publicBooking) };
    } catch {
      return { trips: [], available: false }; // preview sem banco: honesto, sem inventar
    }
  },

  getTrip: async (ownerId, code) => {
    try {
      const booking: any = await storage.getBookingByReference(code);
      if (!booking || booking.userId !== ownerId) return null; // outro dono = 404
      return publicBooking(booking);
    } catch {
      return null;
    }
  },

  // Fila unificada da MIA (vigilância do presidente, 18/dez/2026):
  // escaladas do chat, sessões ao vivo pedidas/ativas com última fala
  // do cliente, cruzeiros na fila e escaladas de voz. Só admin:read.
  // Prévia truncada p/ a vigilância agir; nada de documento/pagamento.
  adminPending: async () => {
    const preview = (v: unknown) => typeof v === "string" ? v.slice(0, 280) : null;
    try {
      const [liveRequests, liveActive, escalations, cruiseQueued, chatEscalated] = await Promise.all([
        storage.getLiveSessionRequests().catch(() => []),
        storage.getActiveLiveSessions().catch(() => []),
        storage.getAllVoiceEscalations().catch(() => []),
        storage.listCruiseRequests("queued").catch(() => []),
        db.select().from(conversations)
          .where(eq(conversations.escalated, true))
          .orderBy(desc(conversations.escalatedAt)).limit(50).catch(() => []),
      ]);
      const open = (Array.isArray(escalations) ? escalations : []).filter((e: any) => e.status !== "resolved");
      const liveAll = [...(liveRequests as any[]), ...(liveActive as any[])];
      const liveItems = await Promise.all(liveAll.slice(0, 50).map(async (r: any) => {
        const msgs = await storage.getLiveSessionMessages(r.id).catch(() => []);
        const lastClient = [...msgs].reverse().find((m: any) => m.role === "client");
        const lastAny = msgs[msgs.length - 1];
        return {
          type: "live_session", id: r.id ?? null, status: r.status ?? null,
          language: r.language ?? null, entryPoint: r.entryPoint ?? null,
          createdAt: r.createdAt ?? null,
          lastClientAt: lastClient?.createdAt ?? null,
          lastClientPreview: preview(lastClient?.content),
          lastRole: lastAny?.role ?? null,
          awaitingHuman: !!lastClient && lastAny?.role !== "admin",
        };
      }));
      const chatItems = await Promise.all((chatEscalated as any[]).filter((c:any)=>!c.resolved).map(async (c: any) => {
        const msgs = await db.select().from(messages)
          .where(eq(messages.conversationId, c.id)).orderBy(desc(messages.createdAt)).limit(1).catch(() => []);
        return {
          type: "mia_escalation", id: c.id ?? null, language: c.language ?? null,
          createdAt: c.escalatedAt ?? c.createdAt ?? null,
          lastPreview: preview(msgs[0]?.content), lastRole: msgs[0]?.role ?? null,
        };
      }));
      return {
        pending: [
          ...chatItems,
          ...liveItems,
          ...(cruiseQueued as any[]).slice(0, 50).map((r: any) => ({
            type: "cruise_request", id: r.id ?? null, protocol: r.protocol ?? null,
            region: r.region ?? null, language: r.language ?? null, createdAt: r.createdAt ?? null,
          })),
          ...open.map((e: any) => ({
            type: "voice_escalation", id: e.id ?? null, reason: e.reason ?? null, createdAt: e.createdAt ?? null,
          })),
        ],
        counts: {
          miaEscalations: chatItems.length,
          liveSessions: liveItems.length,
          cruiseQueued: (cruiseQueued as any[]).length,
          openVoiceEscalations: open.length,
        },
        checkedAt: new Date().toISOString(),
      };
    } catch {
      return { pending: [], available: false };
    }
  },
};

export function registerConnectorRoutes(app: Express) {
  app.use("/api/connector/v1", async (req: Request, res: Response) => {
    try {
      const query = new URLSearchParams(req.query as Record<string, string>);
      const headers: Record<string, string | undefined> = {
        authorization: req.headers.authorization,
      };
      const path = "/api/connector/v1" + (req.path === "/" ? "" : req.path);
      const { status, body } = await handleConnector(req.method, path, query, headers, deps);
      res.status(status).json(body);
    } catch (err) {
      console.error("[connector] handler failed:", err instanceof Error ? err.message : err);
      res.status(500).json({ error: { code: "internal" } }); // [Marcos] texto final
    }
  });
}
