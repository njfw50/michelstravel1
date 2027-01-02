import { pgTable, text, serial, integer, boolean, timestamp, jsonb, decimal, uuid } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Import auth models - CRITICAL for Replit Auth
export * from "./models/auth";
import { users } from "./models/auth";

// Import chat models for AI chatbot
export * from "./models/chat";
import { conversations } from "./models/chat";

// === FLIGHT SEARCH CACHE (For SEO & History) ===
export const flightSearches = pgTable("flight_searches", {
  id: uuid("id").primaryKey().defaultRandom(),
  origin: text("origin").notNull(),
  destination: text("destination").notNull(),
  departureDate: text("departure_date").notNull(), // YYYY-MM-DD
  returnDate: text("return_date"),
  passengers: integer("passengers").default(1),
  adults: integer("adults").default(1),
  children: integer("children").default(0),
  infants: integer("infants").default(0),
  cabinClass: text("cabin_class").default("economy"),
  searchCount: integer("search_count").default(1),
  lastSearchedAt: timestamp("last_searched_at").defaultNow(),
});

// === BOOKINGS (Commission Tracking) ===
export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  referenceCode: text("reference_code").unique(),
  userId: uuid("user_id").references(() => users.id),
  featuredDealId: uuid("featured_deal_id").references(() => featuredDeals.id),
  bookingType: text("booking_type").notNull().default("travel"),
  flightData: jsonb("flight_data").notNull(),
  passengerDetails: jsonb("passenger_details").notNull(),
  totalPrice: decimal("total_price", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").default("USD"),
  status: text("status").default("pending"), // pending, confirmed, cancelled, completed
  commissionRate: decimal("commission_rate", { precision: 5, scale: 2 }).default("0.085"),
  commissionAmount: decimal("commission_amount", { precision: 12, scale: 2 }),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripePaymentStatus: text("stripe_payment_status").default("pending"),
  stripeReceiptUrl: text("stripe_receipt_url"),
  confirmationEmailSent: boolean("confirmation_email_sent").default(false),
  contactEmail: text("contact_email").notNull(),
  contactPhone: text("contact_phone"),
  destination: text("destination"),
  departureDate: text("departure_date"),
  returnDate: text("return_date"),
  provider: text("provider"),
  providerBookingId: text("provider_booking_id"),
  providerBookingReference: text("provider_booking_reference"),
  providerPrebookId: text("provider_prebook_id"),
  providerTransactionId: text("provider_transaction_id"),
  lastProviderWebhookAt: timestamp("last_provider_webhook_at"),
  duffelOrderId: text("duffel_order_id"),
  duffelBookingReference: text("duffel_booking_reference"),
  ticketStatus: text("ticket_status").default("pending"),
  ticketNumber: text("ticket_number"),
  airlineInitiatedChanges: jsonb("airline_initiated_changes"),
  lastDuffelWebhookAt: timestamp("last_duffel_webhook_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// === STRIPE WEBHOOK EVENTS (Idempotency ledger for Stripe webhooks) ===
// One row per Stripe event id, claimed BEFORE fulfillment runs. A redelivery
// of the same event id is skipped, so a Duffel order is never created twice
// for one payment. bookingId is TEXT (no FK) so a claim never fails on an
// unknown/legacy booking reference — fulfillment itself re-validates it.
export const stripeWebhookEvents = pgTable("stripe_webhook_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: text("event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  bookingId: text("booking_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const nuiteeWebhookEvents = pgTable("nuitee_webhook_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: text("event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  bookingId: text("booking_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

// === SITE SETTINGS (Admin Control) ===
export const siteSettings = pgTable("site_settings", {
  id: serial("id").primaryKey(),
  siteName: text("site_name").default("Michel's Travel"),
  commissionPercentage: decimal("commission_percentage", { precision: 5, scale: 2 }).default("8.50"),
  heroTitle: text("hero_title").default("Find Your Next Adventure"),
  heroSubtitle: text("hero_subtitle").default("Best prices on flights worldwide."),
  testMode: boolean("test_mode").default(true).notNull(),
  // Registro extensível de provedores de API (presidente 21/dez/2026): Duffel,
  // Nuitee e outras companhias cadastráveis no painel. Só nomes de env de
  // chave — valor de chave nunca no banco. Ver shared/providers.ts.
  providerRegistry: jsonb("provider_registry"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// === SEO BLOG POSTS ===
export const blogPosts = pgTable("blog_posts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  content: text("content").notNull(),
  excerpt: text("excerpt"),
  coverImage: text("cover_image"),
  language: text("language").default("pt").notNull(),
  isPublished: boolean("is_published").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// === LIVE SESSIONS (Agent-Client Real-time Sales) ===
export const liveSessions = pgTable("live_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  accessToken: text("access_token").notNull(),
  conversationId: uuid("conversation_id").references(() => conversations.id),
  visitorId: text("visitor_id"),
  language: text("language").default("pt"),
  serviceMode: text("service_mode").default("standard"),
  entryPoint: text("entry_point").default("chatbot"),
  contextSnapshot: jsonb("context_snapshot"),
  status: text("status").default("requested").notNull(), // requested, active, closed
  whatsappLink: text("whatsapp_link"),
  approvedOfferId: text("approved_offer_id"),
  approvedFlightData: jsonb("approved_flight_data"),
  bookingId: uuid("booking_id"),
  bookingStatus: text("booking_status"), // null, approved, documents_requested, documents_submitted, booking_created, payment_pending, confirmed
  customerName: text("customer_name"),
  customerEmail: text("customer_email"),
  customerPhone: text("customer_phone"),
  submittedDocuments: jsonb("submitted_documents"),
  createdAt: timestamp("created_at").defaultNow(),
  closedAt: timestamp("closed_at"),
});

export const liveSessionBlocks = pgTable("live_session_blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull().references(() => liveSessions.id, { onDelete: "cascade" }),
  blockType: text("block_type").notNull(), // search_results, offer_detail, pricing, baggage, custom_note
  payload: jsonb("payload").notNull(),
  shared: boolean("shared").default(false).notNull(),
  sortOrder: integer("sort_order").default(0),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const liveSessionMessages = pgTable("live_session_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull().references(() => liveSessions.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // admin, client
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// === INTERNAL MESSENGER ===
export const internalThreads = pgTable("internal_threads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  subject: text("subject").notNull(),
  status: text("status").default("open").notNull(),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const internalMessages = pgTable("internal_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  threadId: uuid("thread_id").notNull().references(() => internalThreads.id, { onDelete: "cascade" }),
  senderRole: text("sender_role").notNull(),
  senderName: text("sender_name"),
  content: text("content").notNull(),
  readByAdmin: boolean("read_by_admin").default(false),
  readByUser: boolean("read_by_user").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// === VOICE ESCALATIONS (Phone Assistant) ===
export const voiceEscalations = pgTable("voice_escalations", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type").notNull(), // 'voice' or 'chat'
  reason: text("reason").notNull(),
  customerPhone: text("customer_phone"),
  summary: text("summary"),
  callSid: text("call_sid"),
  status: text("status").default("pending").notNull(), // pending, in_progress, resolved
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

// === SENIOR ALERTS (Assistência Sênior) ===
export const seniorAlerts = pgTable("senior_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id),
  bookingId: uuid("booking_id").references(() => bookings.id),
  type: text("type").notNull(), // 'panic_button', 'confusion_detected', 'connection_risk', 'gate_change'
  status: text("status").default("pending").notNull(), // pending, in_progress, resolved
  message: text("message"), // e.g: "Passageiro solicitou ajuda humana."
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

// === CRUISE REQUESTS (formulário de busca de cruzeiro, 17/dez/2026) ===
// Fila assistida: cliente pede no site, Muse busca pessoalmente no
// CB Agent Tools (bastidor, white-label) e retorna cotação datada em
// tiers; fechamento/pagamento do presidente. Sem preço prometido.
export const cruiseRequests = pgTable("cruise_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  protocol: text("protocol").notNull().unique(), // MT-CRZ-XXXXXX
  status: text("status").default("queued").notNull(), // queued, searching, quoted, closed
  region: text("region").notNull(),
  departurePort: text("departure_port"),
  month: text("month"), // YYYY-MM
  exactDate: text("exact_date"), // YYYY-MM-DD
  nights: text("nights"),
  adults: integer("adults").default(2).notNull(),
  childrenAges: jsonb("children_ages"),
  cabin: text("cabin"),
  budget: text("budget"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  notes: text("notes"),
  language: text("language").default("pt"),
  source: text("source").default("site-cruzeiros"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// === FEATURED DEALS (Zapier/Social Media Promotions) ===
export const featuredDeals = pgTable("featured_deals", {
  id: uuid("id").primaryKey().defaultRandom(),
  origin: text("origin").notNull(),
  originCity: text("origin_city"),
  destination: text("destination").notNull(),
  destinationCity: text("destination_city"),
  departureDate: text("departure_date"),
  returnDate: text("return_date"),
  price: decimal("price", { precision: 12, scale: 2 }),
  currency: text("currency").default("USD"),
  airline: text("airline"),
  cabinClass: text("cabin_class").default("economy"),
  stops: integer("stops").default(0),
  duration: text("duration"),
  headline: text("headline"),
  description: text("description"),
  imageUrl: text("image_url"),
  isAutomatic: boolean("is_automatic").default(false),
  isActive: boolean("is_active").default(true),
  // Lote auditável que escreveu a oferta (featured_deal_batches);
  // oferta automática sem lote não entra na vitrine (22/dez/2026).
  batchId: text("batch_id"),
  lastPublishedAt: timestamp("last_published_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Registro auditável de cada lote da automação de ofertas da home:
// escritor único (advisory lock) grava o lote/manifesto ANTES de
// trocar as ofertas; nenhuma troca sem registro (22/dez/2026).
export const featuredDealBatches = pgTable("featured_deal_batches", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  dealCount: integer("deal_count").notNull().default(0),
  manifest: jsonb("manifest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// === CUSTOMER CRM (Customer 360) ===
export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id),
  visitorId: text("visitor_id").unique(), // For linking anonymous visitors
  fullName: text("full_name"),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  loyaltyPoints: integer("loyalty_points").default(0),
  preferences: jsonb("preferences"), // JSON for travel preferences, restrictions, etc.
  notes: text("notes"), // Internal concierge notes
  tags: jsonb("tags"), // Segmentations like ["VIP", "Frequent", "High-Value"]
  totalBookings: integer("total_bookings").default(0),
  region: text("region"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// === FINANCIAL TRANSACTIONS ===
export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  paymentIntentId: text("payment_intent_id"),
  type: text("type").notNull(), // 'payment', 'refund', 'commission_payout'
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").default("USD").notNull(),
  status: text("status").notNull(), // 'pending', 'succeeded', 'failed', 'refunded'
  metadata: jsonb("metadata"), // Raw gateway response or details
  createdAt: timestamp("created_at").defaultNow(),
});

// === BOOKING LOGS (Trip Timeline) ===
export const bookingLogs = pgTable("booking_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  event: text("event").notNull(), // 'created', 'confirmed', 'docs_requested', 'gate_change_notified', etc.
  message: text("message"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

// === KNOWLEDGE BASE (Admin Training for Mia) ===
export const knowledgeBase = pgTable("knowledge_base", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: text("category").notNull(), // 'senior', 'flights', 'policy', 'safety'
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  language: text("language").default("pt").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});


// === RELATIONS ===
export const bookingsRelations = relations(bookings, ({ one }) => ({
  user: one(users, {
    fields: [bookings.userId],
    references: [users.id],
  }),
}));

// === ZOD SCHEMAS ===
export const insertFlightSearchSchema = createInsertSchema(flightSearches).omit({ id: true, searchCount: true, lastSearchedAt: true });
export const insertBookingSchema = createInsertSchema(bookings).omit({ id: true, createdAt: true, commissionAmount: true });
export const insertSiteSettingsSchema = createInsertSchema(siteSettings).omit({ id: true, updatedAt: true });
export const insertBlogPostSchema = createInsertSchema(blogPosts).omit({ id: true, createdAt: true });
export const insertLiveSessionSchema = createInsertSchema(liveSessions).omit({ id: true, createdAt: true, closedAt: true });
export const insertLiveSessionBlockSchema = createInsertSchema(liveSessionBlocks).omit({ id: true, updatedAt: true });
export const insertLiveSessionMessageSchema = createInsertSchema(liveSessionMessages).omit({ id: true, createdAt: true });
export const insertInternalThreadSchema = createInsertSchema(internalThreads).omit({ id: true, createdAt: true, lastMessageAt: true });
export const insertInternalMessageSchema = createInsertSchema(internalMessages).omit({ id: true, createdAt: true });
export const insertVoiceEscalationSchema = createInsertSchema(voiceEscalations).omit({ id: true, createdAt: true, resolvedAt: true });
export const insertCruiseRequestSchema = createInsertSchema(cruiseRequests).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSeniorAlertSchema = createInsertSchema(seniorAlerts).omit({ id: true, createdAt: true, resolvedAt: true });
export const insertFeaturedDealSchema = createInsertSchema(featuredDeals).omit({ id: true, createdAt: true, lastPublishedAt: true });
export const insertCustomerSchema = createInsertSchema(customers).omit({ id: true, createdAt: true, updatedAt: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true, createdAt: true });
export const insertBookingLogSchema = createInsertSchema(bookingLogs).omit({ id: true, createdAt: true });
export const insertStripeWebhookEventSchema = createInsertSchema(stripeWebhookEvents).omit({ id: true, createdAt: true });
export const insertKnowledgeBaseSchema = createInsertSchema(knowledgeBase).omit({ id: true, updatedAt: true });

// === TYPES ===
export type FlightSearch = typeof flightSearches.$inferSelect;
export type InsertFlightSearch = z.infer<typeof insertFlightSearchSchema>;

export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = z.infer<typeof insertBookingSchema>;

export type SiteSetting = typeof siteSettings.$inferSelect;
export type InsertSiteSetting = z.infer<typeof insertSiteSettingsSchema>;

export type BlogPost = typeof blogPosts.$inferSelect;
export type InsertBlogPost = z.infer<typeof insertBlogPostSchema>;

export type LiveSession = typeof liveSessions.$inferSelect;
export type InsertLiveSession = z.infer<typeof insertLiveSessionSchema>;
export type LiveSessionBlock = typeof liveSessionBlocks.$inferSelect;
export type InsertLiveSessionBlock = z.infer<typeof insertLiveSessionBlockSchema>;
export type LiveSessionMessage = typeof liveSessionMessages.$inferSelect;
export type InsertLiveSessionMessage = z.infer<typeof insertLiveSessionMessageSchema>;

export type InternalThread = typeof internalThreads.$inferSelect;
export type InsertInternalThread = z.infer<typeof insertInternalThreadSchema>;
export type InternalMessage = typeof internalMessages.$inferSelect;
export type InsertInternalMessage = z.infer<typeof insertInternalMessageSchema>;

export type VoiceEscalation = typeof voiceEscalations.$inferSelect;
export type CruiseRequest = typeof cruiseRequests.$inferSelect;
export type InsertCruiseRequest = z.infer<typeof insertCruiseRequestSchema>;
export type InsertVoiceEscalation = z.infer<typeof insertVoiceEscalationSchema>;

export type SeniorAlert = typeof seniorAlerts.$inferSelect;
export type InsertSeniorAlert = z.infer<typeof insertSeniorAlertSchema>;

export type FeaturedDeal = typeof featuredDeals.$inferSelect;
export type InsertFeaturedDeal = z.infer<typeof insertFeaturedDealSchema>;

export type Customer = typeof customers.$inferSelect;
export type InsertCustomer = z.infer<typeof insertCustomerSchema>;

export type Transaction = typeof transactions.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;

export type BookingLog = typeof bookingLogs.$inferSelect;
export type StripeWebhookEvent = typeof stripeWebhookEvents.$inferSelect;
export type InsertStripeWebhookEvent = z.infer<typeof insertStripeWebhookEventSchema>;
export type InsertBookingLog = z.infer<typeof insertBookingLogSchema>;

export type KnowledgeBaseEntry = typeof knowledgeBase.$inferSelect;
export type InsertKnowledgeBaseEntry = z.infer<typeof insertKnowledgeBaseSchema>;


// === API TYPES ===
// Search Query Params
export interface FlightSearchParams {
  origin: string;
  destination: string;
  date: string; // YYYY-MM-DD
  returnDate?: string;
  passengers?: string;
  adults?: string;
  children?: string;
  infants?: string;
  /* Idades na data da viagem, uma por criança (2–11) / bebê (0–1):
     contagem sem idade não passa na busca (fail-closed). */
  childAges?: number[];
  infantAges?: number[];
  cabinClass?: string;
  tripType?: string;
  nonStop?: boolean;
  maxConnections?: number;
  legs?: { origin: string; destination: string; date: string }[];
}

export interface FlightSegment {
  segmentId: string;
  carrierCode: string;
  carrierName: string;
  flightNumber: string;
  aircraftType: string | null;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  originCode: string;
  originName: string;
  originCity: string | null;
  originTerminal: string | null;
  destinationCode: string;
  destinationName: string;
  destinationCity: string | null;
  destinationTerminal: string | null;
}

export interface FlightSlice {
  duration: string;
  /* Bagagem incluída NESTA perna (mínimo entre segmentos/passageiros,
     nunca promessa maior que a da companhia). Frente 2, 17/dez/2026. */
  baggages?: FlightPassengerBaggage[];
  originCode: string;
  originCity: string | null;
  destinationCode: string;
  destinationCity: string | null;
  segments: FlightSegment[];
}

export interface FlightPassengerBaggage {
  type: string;
  quantity: number;
}

export interface FlightPassengerInfo {
  passengerId: string;
  passengerType: string;
  cabinClass: string;
  cabinClassName: string;
  baggages: FlightPassengerBaggage[];
  fareBrandName: string | null;
}

export interface FlightOffer {
  id: string;
  /* White-label: cliente nunca vê fornecedor. checkoutMode diz como
     paga/emite; offerRef é a referência opaca da oferta escolhida. */
  checkoutMode?: "direct";
  offerRef?: string;
  airline: string;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  price: number;
  currency: string;
  stops: number;
  expiresAt?: string | null;
  logoUrl?: string | null;
  aircraftType?: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  originCode?: string | null;
  destinationCode?: string | null;
  cabinClass?: string | null;
  slices?: FlightSlice[];
  passengers?: FlightPassengerInfo[];
  passengerIdentityDocumentsRequired?: boolean;
  taxAmount?: string | null;
  baseAmount?: string | null;
  totalEmissionsKg?: string | null;
  supportedLoyaltyProgrammes?: string[];
  availableServices?: FlightAvailableService[];
  conditions?: {
    changeBeforeDeparture?: { allowed: boolean; penaltyAmount?: string; penaltyCurrency?: string } | null;
    refundBeforeDeparture?: { allowed: boolean; penaltyAmount?: string; penaltyCurrency?: string } | null;
  } | null;
}

export interface FlightAvailableService {
  id: string;
  type: string;
  totalAmount: string;
  totalCurrency: string;
  maxQuantity: number;
  passengerIds: string[];
  segmentIds: string[];
  metadata?: any;
}

export interface SeatMapCabin {
  cabinClass: string;
  aisles: number;
  rows: SeatMapRow[];
  wings?: { firstRowIndex: number; lastRowIndex: number } | null;
}

export interface SeatMapRow {
  sections: SeatMapSection[];
}

export interface SeatMapSection {
  elements: SeatMapElement[];
}

export interface SeatMapElement {
  type: string;
  designator?: string;
  name?: string;
  disclosures?: string[];
  available?: boolean;
  totalAmount?: string;
  totalCurrency?: string;
  serviceId?: string;
}

export interface SeatMap {
  segmentId: string;
  cabins: SeatMapCabin[];
}

export interface OrderSyncResult {
  synced: boolean;
  status?: string;
  bookingReference?: string;
  ticketNumbers?: string[];
  documents?: Array<{ type: string; uniqueIdentifier?: string }>;
  availableActions?: string[];
  conditions?: any;
  airlineInitiatedChanges?: any[];
  slices?: any[];
  paymentStatus?: any;
}

// === UNIVERSAL TICKET PRICES (base própria; fonte interna) ===
// Preço de ingresso Universal vive aqui, atualizado por recotação
// verificada internamente. O site lê esta base; frescor 36h fail-closed
// é aplicado na leitura (shared/universalTickets.ts).
export const universalTicketPrices = pgTable("universal_ticket_prices", {
  id: text("id").primaryKey(), // ex.: uor-2d-park-to-park-adult
  days: integer("days").notNull(),
  type: text("type").notNull(), // base | park-to-park
  parks: jsonb("parks").notNull(), // ["usf","ioa"] etc.
  audience: text("audience").notNull(), // adult | child
  express: boolean("express").default(false).notNull(),
  useWindowDays: integer("use_window_days"),
  dateSpecific: boolean("date_specific").default(false).notNull(),
  priceAmount: decimal("price_amount", { precision: 12, scale: 2 }),
  currency: text("currency").default("USD").notNull(),
  taxesIncluded: boolean("taxes_included"),
  source: text("source").default("Michels Travel").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  validFrom: text("valid_from"),
  validUntil: text("valid_until"),
  conditions: text("conditions"),
  // Hash do manifesto de preço (shared/priceManifest.ts): linha sem
  // hash que confira não exibe preço (fail-closed, 22/dez/2026).
  manifestHash: text("manifest_hash"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const universalTicketPriceHistory = pgTable("universal_ticket_price_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: text("ticket_id").notNull(),
  priceAmount: decimal("price_amount", { precision: 12, scale: 2 }),
  currency: text("currency").default("USD").notNull(),
  source: text("source").default("Michels Travel").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  snapshot: jsonb("snapshot"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
