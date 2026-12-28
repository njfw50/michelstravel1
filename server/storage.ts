import { db } from "./db";
import { eq, desc, sql, and } from "drizzle-orm";
import {
  flightSearches, bookings, siteSettings, blogPosts, users,
  liveSessions, liveSessionBlocks, liveSessionMessages,
  internalThreads, internalMessages, voiceEscalations, featuredDeals,
  seniorAlerts, customers, transactions, bookingLogs, knowledgeBase, cruiseRequests,
  type FlightSearch, type InsertFlightSearch,
  type Booking, type InsertBooking,
  type SiteSetting, type InsertSiteSetting,
  type BlogPost, type InsertBlogPost,
  type LiveSession, type InsertLiveSession,
  type LiveSessionBlock, type InsertLiveSessionBlock,
  type LiveSessionMessage, type InsertLiveSessionMessage,
  type InternalThread, type InsertInternalThread,
  type InternalMessage, type InsertInternalMessage,
  type VoiceEscalation, type InsertVoiceEscalation,
  type FeaturedDeal, type InsertFeaturedDeal,
  type SeniorAlert, type InsertSeniorAlert,
  type Customer, type InsertCustomer,
  type Transaction, type InsertTransaction,
  type BookingLog, type InsertBookingLog,
  type KnowledgeBaseEntry, type InsertKnowledgeBaseEntry,
  type CruiseRequest, type InsertCruiseRequest,
} from "@shared/schema";

// Import Auth Storage
import { authStorage, type IAuthStorage } from "./replit_integrations/auth";

type StorageInsertBooking = typeof bookings.$inferInsert;

export interface IStorage extends IAuthStorage {
  // Flights
  createFlightSearch(search: InsertFlightSearch): Promise<FlightSearch>;
  getFlightSearches(): Promise<FlightSearch[]>;
  getPopularDestinations(): Promise<FlightSearch[]>;

  // Bookings
  createBooking(booking: StorageInsertBooking): Promise<Booking>;
  updateBooking(id: string, updates: Partial<StorageInsertBooking>): Promise<Booking | undefined>;
  getBookings(userId: string): Promise<Booking[]>;
  getBooking(id: string): Promise<Booking | undefined>;
  getBookingByReference(referenceCode: string): Promise<Booking | undefined>;
  getBookingByReferenceAndEmail(referenceCode: string, email: string): Promise<Booking | undefined>;

  // Settings
  getSiteSettings(): Promise<SiteSetting | undefined>;
  upsertSiteSettings(settings: InsertSiteSetting): Promise<SiteSetting>;

  // Blog
  getBlogPosts(language?: string): Promise<BlogPost[]>;
  getBlogPost(slug: string, preferredLanguage?: string): Promise<BlogPost | undefined>;
  createBlogPost(post: InsertBlogPost): Promise<BlogPost>;

  // Profile
  updateUserProfile(userId: string, profile: { firstName?: string; lastName?: string; phone?: string }): Promise<any>;

  // Live Sessions
  createLiveSession(session: InsertLiveSession): Promise<LiveSession>;
  getLiveSession(id: string): Promise<LiveSession | undefined>;
  getLiveSessionByVisitor(visitorId: string): Promise<LiveSession | undefined>;
  getLiveSessionRequests(): Promise<LiveSession[]>;
  getActiveLiveSessions(): Promise<LiveSession[]>;
  updateLiveSessionStatus(id: string, status: string): Promise<LiveSession | undefined>;
  updateLiveSession(id: string, updates: Record<string, any>): Promise<LiveSession | undefined>;
  createLiveSessionBlock(block: InsertLiveSessionBlock): Promise<LiveSessionBlock>;
  updateLiveSessionBlock(id: string, updates: Partial<InsertLiveSessionBlock>): Promise<LiveSessionBlock | undefined>;
  getLiveSessionBlocks(sessionId: string, sharedOnly?: boolean): Promise<LiveSessionBlock[]>;
  deleteLiveSessionBlock(id: string): Promise<void>;
  createLiveSessionMessage(msg: InsertLiveSessionMessage): Promise<LiveSessionMessage>;
  getLiveSessionMessages(sessionId: string): Promise<LiveSessionMessage[]>;

  // Internal Messenger
  createInternalThread(thread: InsertInternalThread): Promise<InternalThread>;
  getInternalThreadsByUser(userId: string): Promise<InternalThread[]>;
  getAllInternalThreads(): Promise<(InternalThread & { userName?: string; userEmail?: string; unreadCount?: number })[]>;
  getInternalThread(id: string): Promise<InternalThread | undefined>;
  createInternalMessage(msg: InsertInternalMessage): Promise<InternalMessage>;
  getInternalMessages(threadId: string): Promise<InternalMessage[]>;
  markMessagesRead(threadId: string, role: "admin" | "user"): Promise<void>;
  getUnreadCountForUser(userId: string): Promise<number>;
  getUnreadCountForAdmin(): Promise<number>;

  // Voice Escalations
  createVoiceEscalation(escalation: InsertVoiceEscalation): Promise<VoiceEscalation>;
  getAllVoiceEscalations(): Promise<VoiceEscalation[]>;
  updateVoiceEscalation(id: string, updates: Partial<InsertVoiceEscalation>): Promise<VoiceEscalation | undefined>;

  // Featured Deals (Zapier)
  getFeaturedDeals(activeOnly?: boolean): Promise<FeaturedDeal[]>;
  getFeaturedDeal(id: string): Promise<FeaturedDeal | undefined>;
  createFeaturedDeal(deal: InsertFeaturedDeal): Promise<FeaturedDeal>;
  updateFeaturedDeal(id: string, updates: Partial<InsertFeaturedDeal>): Promise<FeaturedDeal | undefined>;
  deleteFeaturedDeal(id: string): Promise<void>;

  // Senior Alerts
  getSeniorAlerts(statusFilter?: string): Promise<SeniorAlert[]>;
  createSeniorAlert(alert: InsertSeniorAlert): Promise<SeniorAlert>;
  updateSeniorAlert(id: string, updates: Partial<InsertSeniorAlert>): Promise<SeniorAlert | undefined>;

  // Stripe
  getProduct(productId: string): Promise<any>;
  listProducts(active?: boolean, limit?: number, offset?: number): Promise<any[]>;
  listProductsWithPrices(active?: boolean, limit?: number, offset?: number): Promise<any[]>;
  getPrice(priceId: string): Promise<any>;
  listPrices(active?: boolean, limit?: number, offset?: number): Promise<any[]>;
  getPricesForProduct(productId: string): Promise<any[]>;
  getSubscription(subscriptionId: string): Promise<any>;
  updateUserStripeInfo(userId: string, stripeInfo: { stripeCustomerId?: string; stripeSubscriptionId?: string }): Promise<any>;

  // Customer CRM
  createCustomer(customer: InsertCustomer): Promise<Customer>;
  getCustomerByVisitor(visitorId: string): Promise<Customer | undefined>;
  updateCustomer(id: string, updates: Partial<InsertCustomer>): Promise<Customer | undefined>;

  // Transactions
  createTransaction(tx: InsertTransaction): Promise<Transaction>;
  getTransactionsByBooking(bookingId: string): Promise<Transaction[]>;

  // Booking Logs
  createBookingLog(log: InsertBookingLog): Promise<BookingLog>;
  getBookingLogs(bookingId: string): Promise<BookingLog[]>;

  // Cruise Requests (fila assistida de cruzeiros)
  createCruiseRequest(request: InsertCruiseRequest): Promise<CruiseRequest>;
  listCruiseRequests(status?: string): Promise<CruiseRequest[]>;
  getCruiseRequestByProtocol(protocol: string): Promise<CruiseRequest | null>;
  updateCruiseRequest(protocol: string, patch: Partial<InsertCruiseRequest>): Promise<CruiseRequest | null>;
  cruiseTicketContext(protocol: string): Promise<{ position: number | null; nowCalling: string | null; recentCalled: string[]; nextInQueue: string[]; queueLength: number }>;

  // Knowledge Base
  getKnowledgeBaseEntries(category?: string, language?: string): Promise<KnowledgeBaseEntry[]>;
  createKnowledgeBaseEntry(entry: InsertKnowledgeBaseEntry): Promise<KnowledgeBaseEntry>;
  deleteKnowledgeBaseEntry(id: string): Promise<void>;

}

export class DatabaseStorage implements IStorage {
  // --- Auth Delegate ---
  getUser = authStorage.getUser;
  upsertUser = authStorage.upsertUser;

  // --- Flights ---
  async createFlightSearch(search: InsertFlightSearch): Promise<FlightSearch> {
    const [newSearch] = await db.insert(flightSearches).values(search).returning();
    return newSearch;
  }

  async getFlightSearches(): Promise<FlightSearch[]> {
    return await db.select().from(flightSearches).orderBy(desc(flightSearches.lastSearchedAt));
  }

  async getPopularDestinations(): Promise<FlightSearch[]> {
    // Simplified: just return recent searches as "popular" for now
    return await db.select().from(flightSearches).limit(5).orderBy(desc(flightSearches.searchCount));
  }

  // --- Bookings ---
  async createBooking(booking: StorageInsertBooking): Promise<Booking> {
    const [newBooking] = await db.insert(bookings).values(booking).returning();
    return newBooking;
  }

  async updateBooking(id: string, updates: Partial<StorageInsertBooking>): Promise<Booking | undefined> {
    const [b] = await db.update(bookings).set(updates).where(eq(bookings.id, id)).returning();
    return b;
  }

  // Sem userId NÃO lista tudo (fail-closed): a lista completa é só
  // /api/admin/bookings, atrás de requireAdmin.
  async getBookings(userId: string): Promise<Booking[]> {
    return await db.select().from(bookings).where(eq(bookings.userId, userId)).orderBy(desc(bookings.createdAt));
  }

  async getBooking(id: string): Promise<Booking | undefined> {
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id));
    return booking;
  }

  async getBookingByReference(referenceCode: string): Promise<Booking | undefined> {
    const [booking] = await db.select().from(bookings).where(eq(bookings.referenceCode, referenceCode));
    return booking;
  }

  async getBookingByReferenceAndEmail(referenceCode: string, email: string): Promise<Booking | undefined> {
    // Caixa-insensível dos dois lados: o e-mail gravado pode ter
    // maiúsculas e a consulta do cliente não pode falhar por isso.
    const [booking] = await db.select().from(bookings).where(
      and(
        sql`upper(${bookings.referenceCode}) = ${referenceCode.trim().toUpperCase()}`,
        sql`lower(${bookings.contactEmail}) = ${email.trim().toLowerCase()}`
      )
    );
    return booking;
  }

  // --- Settings ---
  async getSiteSettings(): Promise<SiteSetting | undefined> {
    const [settings] = await db.select().from(siteSettings).limit(1);
    return settings;
  }

  async upsertSiteSettings(settings: InsertSiteSetting): Promise<SiteSetting> {
    // Only one settings row allowed, simplified upsert logic
    const existing = await this.getSiteSettings();
    if (existing) {
      const [updated] = await db.update(siteSettings).set({ ...settings, updatedAt: new Date() } as any).where(eq(siteSettings.id, existing.id)).returning();
      return updated;
    } else {
      const [created] = await db.insert(siteSettings).values(settings as any).returning();
      return created;
    }
  }

  // --- Blog ---
  async getBlogPosts(language?: string): Promise<BlogPost[]> {
    if (language) {
      return await db.select().from(blogPosts).where(and(eq(blogPosts.isPublished, true), eq(blogPosts.language, language))).orderBy(desc(blogPosts.createdAt));
    }
    return await db.select().from(blogPosts).where(eq(blogPosts.isPublished, true)).orderBy(desc(blogPosts.createdAt));
  }

  async getBlogPost(slug: string, preferredLanguage?: string): Promise<BlogPost | undefined> {
    const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
    if (!post) return undefined;
    if (preferredLanguage && post.language !== preferredLanguage && post.coverImage) {
      const [translated] = await db.select().from(blogPosts).where(
        and(
          eq(blogPosts.coverImage, post.coverImage),
          eq(blogPosts.language, preferredLanguage),
          eq(blogPosts.isPublished, true)
        )
      );
      if (translated) return translated;
    }
    return post;
  }

  async createBlogPost(post: InsertBlogPost): Promise<BlogPost> {
    const [newPost] = await db.insert(blogPosts).values(post).returning();
    return newPost;
  }

  // --- Profile ---
  async updateUserProfile(userId: string, profile: { firstName?: string; lastName?: string; phone?: string }) {
    // users não tem firstName/lastName: compõe displayName preservando
    // a parte não enviada (antes o nome editado era descartado).
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof profile.phone === "string") updates.phone = profile.phone;
    if (profile.firstName !== undefined || profile.lastName !== undefined) {
      const [current] = await db.select().from(users).where(eq(users.id, userId));
      const parts = (current?.displayName || "").trim().split(/\s+/).filter(Boolean);
      const firstName = profile.firstName !== undefined ? profile.firstName.trim() : parts[0] || "";
      const lastName =
        profile.lastName !== undefined ? profile.lastName.trim() : parts.slice(1).join(" ");
      updates.displayName = [firstName, lastName].filter(Boolean).join(" ") || null;
    }
    const [user] = await db.update(users).set(updates as any).where(eq(users.id, userId)).returning();
    return user;
  }

  // --- Stripe ---
  async getProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE id = ${productId}`
    );
    return result.rows[0] || null;
  }

  async listProducts(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE active = ${active} LIMIT ${limit} OFFSET ${offset}`
    );
    return result.rows;
  }

  async listProductsWithPrices(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`
        WITH paginated_products AS (
          SELECT id, name, description, metadata, active
          FROM stripe.products
          WHERE active = ${active}
          ORDER BY id
          LIMIT ${limit} OFFSET ${offset}
        )
        SELECT 
          p.id as product_id,
          p.name as product_name,
          p.description as product_description,
          p.active as product_active,
          p.metadata as product_metadata,
          pr.id as price_id,
          pr.unit_amount,
          pr.currency,
          pr.recurring,
          pr.active as price_active,
          pr.metadata as price_metadata
        FROM paginated_products p
        LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
        ORDER BY p.id, pr.unit_amount
      `
    );
    return result.rows;
  }

  async getPrice(priceId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE id = ${priceId}`
    );
    return result.rows[0] || null;
  }

  async listPrices(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE active = ${active} LIMIT ${limit} OFFSET ${offset}`
    );
    return result.rows;
  }

  async getPricesForProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE product = ${productId} AND active = true`
    );
    return result.rows;
  }

  async getSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  async updateUserStripeInfo(userId: string, stripeInfo: {
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
  }) {
    const [user] = await db.update(users).set(stripeInfo).where(eq(users.id, userId)).returning();
    return user;
  }

  // --- Live Sessions ---
  async createLiveSession(session: InsertLiveSession): Promise<LiveSession> {
    const [s] = await db.insert(liveSessions).values(session).returning();
    return s;
  }

  async getLiveSession(id: string): Promise<LiveSession | undefined> {
    const [s] = await db.select().from(liveSessions).where(eq(liveSessions.id, id));
    return s;
  }

  async getLiveSessionByVisitor(visitorId: string): Promise<LiveSession | undefined> {
    const [s] = await db.select().from(liveSessions).where(
      and(eq(liveSessions.visitorId, visitorId), eq(liveSessions.status, "active"))
    ).limit(1);
    if (s) return s;
    const [r] = await db.select().from(liveSessions).where(
      and(eq(liveSessions.visitorId, visitorId), eq(liveSessions.status, "requested"))
    ).orderBy(desc(liveSessions.createdAt)).limit(1);
    return r;
  }

  async getLiveSessionRequests(): Promise<LiveSession[]> {
    return await db.select().from(liveSessions).where(eq(liveSessions.status, "requested")).orderBy(desc(liveSessions.createdAt));
  }

  async getActiveLiveSessions(): Promise<LiveSession[]> {
    return await db.select().from(liveSessions).where(eq(liveSessions.status, "active")).orderBy(desc(liveSessions.createdAt));
  }

  async updateLiveSessionStatus(id: string, status: string): Promise<LiveSession | undefined> {
    const updates: any = { status };
    if (status === "closed") updates.closedAt = new Date();
    const [s] = await db.update(liveSessions).set(updates).where(eq(liveSessions.id, id)).returning();
    return s;
  }

  async updateLiveSession(id: string, updates: Record<string, any>): Promise<LiveSession | undefined> {
    const [s] = await db.update(liveSessions).set(updates).where(eq(liveSessions.id, id)).returning();
    return s;
  }

  async createLiveSessionBlock(block: InsertLiveSessionBlock): Promise<LiveSessionBlock> {
    const [b] = await db.insert(liveSessionBlocks).values(block).returning();
    return b;
  }

  async updateLiveSessionBlock(id: string, updates: Partial<InsertLiveSessionBlock>): Promise<LiveSessionBlock | undefined> {
    const [b] = await db.update(liveSessionBlocks).set({ ...updates, updatedAt: new Date() } as any).where(eq(liveSessionBlocks.id, id)).returning();
    return b;
  }

  async getLiveSessionBlocks(sessionId: string, sharedOnly?: boolean): Promise<LiveSessionBlock[]> {
    if (sharedOnly) {
      return await db.select().from(liveSessionBlocks).where(
        and(eq(liveSessionBlocks.sessionId, sessionId), eq(liveSessionBlocks.shared, true))
      ).orderBy(liveSessionBlocks.sortOrder);
    }
    return await db.select().from(liveSessionBlocks).where(eq(liveSessionBlocks.sessionId, sessionId)).orderBy(liveSessionBlocks.sortOrder);
  }

  async deleteLiveSessionBlock(id: string): Promise<void> {
    await db.delete(liveSessionBlocks).where(eq(liveSessionBlocks.id, id));
  }

  async createLiveSessionMessage(msg: InsertLiveSessionMessage): Promise<LiveSessionMessage> {
    const [m] = await db.insert(liveSessionMessages).values(msg).returning();
    return m;
  }

  async getLiveSessionMessages(sessionId: string): Promise<LiveSessionMessage[]> {
    return await db.select().from(liveSessionMessages).where(eq(liveSessionMessages.sessionId, sessionId)).orderBy(liveSessionMessages.createdAt);
  }

  // --- Internal Messenger ---
  async createInternalThread(thread: InsertInternalThread): Promise<InternalThread> {
    const [t] = await db.insert(internalThreads).values(thread).returning();
    return t;
  }

  async getInternalThreadsByUser(userId: string): Promise<InternalThread[]> {
    return await db.select().from(internalThreads).where(eq(internalThreads.userId, userId)).orderBy(desc(internalThreads.lastMessageAt));
  }

  async getAllInternalThreads(): Promise<(InternalThread & { userName?: string; userEmail?: string; unreadCount?: number })[]> {
    const result = await db.execute(sql`
      SELECT t.*, u.display_name AS user_name, u.email AS user_email,
        (SELECT COUNT(*) FROM internal_messages m WHERE m.thread_id = t.id AND m.read_by_admin = false) AS unread_count
      FROM internal_threads t
      LEFT JOIN users u ON t.user_id = u.id
      ORDER BY t.last_message_at DESC
    `);
    return result.rows as any;
  }

  async getInternalThread(id: string): Promise<InternalThread | undefined> {
    const [t] = await db.select().from(internalThreads).where(eq(internalThreads.id, id));
    return t;
  }

  async createInternalMessage(msg: InsertInternalMessage): Promise<InternalMessage> {
    const [m] = await db.insert(internalMessages).values(msg).returning();
    await db.update(internalThreads).set({ lastMessageAt: new Date() }).where(eq(internalThreads.id, msg.threadId));
    return m;
  }

  async getInternalMessages(threadId: string): Promise<InternalMessage[]> {
    return await db.select().from(internalMessages).where(eq(internalMessages.threadId, threadId)).orderBy(internalMessages.createdAt);
  }

  async markMessagesRead(threadId: string, role: "admin" | "user"): Promise<void> {
    if (role === "admin") {
      await db.update(internalMessages).set({ readByAdmin: true }).where(eq(internalMessages.threadId, threadId));
    } else {
      await db.update(internalMessages).set({ readByUser: true }).where(eq(internalMessages.threadId, threadId));
    }
  }

  async getUnreadCountForUser(userId: string): Promise<number> {
    const result = await db.execute(sql`
      SELECT COUNT(*) as count FROM internal_messages m
      JOIN internal_threads t ON m.thread_id = t.id
      WHERE t.user_id = ${userId} AND m.read_by_user = false AND m.sender_role = 'admin'
    `);
    return Number(result.rows[0]?.count || 0);
  }

  async getUnreadCountForAdmin(): Promise<number> {
    const result = await db.execute(sql`
      SELECT COUNT(*) as count FROM internal_messages
      WHERE read_by_admin = false AND sender_role = 'user'
    `);
    return Number(result.rows[0]?.count || 0);
  }

  // --- Voice Escalations ---
  async createVoiceEscalation(escalation: InsertVoiceEscalation): Promise<VoiceEscalation> {
    const [newEscalation] = await db.insert(voiceEscalations).values(escalation).returning();
    return newEscalation;
  }

  async getAllVoiceEscalations(): Promise<VoiceEscalation[]> {
    return await db.select().from(voiceEscalations).orderBy(desc(voiceEscalations.createdAt));
  }

  async updateVoiceEscalation(id: string, updates: Partial<InsertVoiceEscalation>): Promise<VoiceEscalation | undefined> {
    const [updated] = await db.update(voiceEscalations).set(updates).where(eq(voiceEscalations.id, id)).returning();
    return updated;
  }

  // --- Cruise Requests ---
  // Regressão 18/dez/2026 (teste real do presidente): o deploy OCI só
  // leva dist/, então migrations/add_cruise_requests.sql nunca entrou na
  // imagem e a tabela não existia em produção — todo envio do formulário
  // de cruzeiros quebrava com 500. Garantia idempotente no servidor:
  // a tabela nasce antes do primeiro uso, sem depender do arquivo.
  private cruiseTableReady: Promise<void> | null = null;
  private ensureCruiseRequestsTable(): Promise<void> {
    if (!this.cruiseTableReady) {
      this.cruiseTableReady = (async () => {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS cruise_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            protocol TEXT NOT NULL UNIQUE,
            status TEXT NOT NULL DEFAULT 'queued',
            region TEXT NOT NULL,
            departure_port TEXT,
            month TEXT,
            exact_date TEXT,
            nights TEXT,
            adults INTEGER NOT NULL DEFAULT 2,
            children_ages JSONB,
            cabin TEXT,
            budget TEXT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT,
            notes TEXT,
            language TEXT DEFAULT 'pt',
            source TEXT DEFAULT 'site-cruzeiros',
            created_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
          )`);
        // Ticket DMV (27/dez/2026): colunas idempotentes + estados novos.
        await db.execute(sql`ALTER TABLE cruise_requests ADD COLUMN IF NOT EXISTS ticket_token TEXT`);
        await db.execute(sql`ALTER TABLE cruise_requests ADD COLUMN IF NOT EXISTS called_at TIMESTAMP`);
        await db.execute(sql`ALTER TABLE cruise_requests ADD COLUMN IF NOT EXISTS quoted_at TIMESTAMP`);
        await db.execute(sql`ALTER TABLE cruise_requests ADD COLUMN IF NOT EXISTS quote JSONB`);
        await db.execute(sql`ALTER TABLE cruise_requests ADD COLUMN IF NOT EXISTS email_status TEXT`);
        await db.execute(sql`DO $$ DECLARE c record; BEGIN FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='cruise_requests'::regclass AND contype='c' LOOP EXECUTE 'ALTER TABLE cruise_requests DROP CONSTRAINT ' || quote_ident(c.conname); END LOOP; END $$`);
        await db.execute(sql`ALTER TABLE cruise_requests ADD CONSTRAINT cruise_requests_status_check CHECK (status IN ('queued','called','in_service','quoted','expired','searching','closed'))`);
        await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_cruise_requests_status ON cruise_requests(status)`);
        await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_cruise_requests_created_at ON cruise_requests(created_at DESC)`);
      })().catch((err) => {
        this.cruiseTableReady = null;
        throw err;
      });
    }
    return this.cruiseTableReady;
  }

  async createCruiseRequest(request: InsertCruiseRequest): Promise<CruiseRequest> {
    await this.ensureCruiseRequestsTable();
    const [created] = await db.insert(cruiseRequests).values(request).returning();
    return created;
  }

  async listCruiseRequests(status?: string): Promise<CruiseRequest[]> {
    await this.ensureCruiseRequestsTable();
    if (status) {
      return await db.select().from(cruiseRequests)
        .where(eq(cruiseRequests.status, status))
        .orderBy(desc(cruiseRequests.createdAt));
    }
    return await db.select().from(cruiseRequests).orderBy(desc(cruiseRequests.createdAt));
  }

  async getCruiseRequestByProtocol(protocol: string): Promise<CruiseRequest | null> {
    await this.ensureCruiseRequestsTable();
    const rows = await db.select().from(cruiseRequests).where(eq(cruiseRequests.protocol, protocol)).limit(1);
    return rows[0] ?? null;
  }

  async updateCruiseRequest(protocol: string, patch: Partial<InsertCruiseRequest>): Promise<CruiseRequest | null> {
    await this.ensureCruiseRequestsTable();
    const rows = await db.update(cruiseRequests).set({ ...patch, updatedAt: new Date() } as any)
      .where(eq(cruiseRequests.protocol, protocol)).returning();
    return rows[0] ?? null;
  }

  async cruiseTicketContext(protocol: string): Promise<{ position: number | null; nowCalling: string | null; recentCalled: string[]; nextInQueue: string[]; queueLength: number }> {
    await this.ensureCruiseRequestsTable();
    const me = await this.getCruiseRequestByProtocol(protocol);
    let position: number | null = null;
    if (me && me.status === 'queued' && me.createdAt) {
      const r: any = await db.execute(sql`SELECT COUNT(*)::int AS n FROM cruise_requests WHERE status='queued' AND created_at <= ${me.createdAt}`);
      position = Number(r.rows?.[0]?.n ?? r[0]?.n ?? 1);
    }
    const rowsOf = (r: any) => (r.rows ?? r ?? []) as any[];
    const calling: any = await db.execute(sql`SELECT protocol FROM cruise_requests WHERE status IN ('called','in_service') ORDER BY called_at DESC NULLS LAST LIMIT 1`);
    const nowCalling = rowsOf(calling)[0]?.protocol ?? null;
    const recent: any = await db.execute(sql`SELECT protocol FROM cruise_requests WHERE status IN ('called','in_service','quoted') AND called_at IS NOT NULL ORDER BY called_at DESC LIMIT 5`);
    const next: any = await db.execute(sql`SELECT protocol FROM cruise_requests WHERE status='queued' ORDER BY created_at ASC LIMIT 5`);
    const qlen: any = await db.execute(sql`SELECT COUNT(*)::int AS n FROM cruise_requests WHERE status='queued'`);
    return { position, nowCalling,
      recentCalled: rowsOf(recent).map((x) => x.protocol),
      nextInQueue: rowsOf(next).map((x) => x.protocol),
      queueLength: Number(rowsOf(qlen)[0]?.n ?? 0) };
  }

  // --- Featured Deals (Zapier) ---
  async getFeaturedDeals(activeOnly = false): Promise<FeaturedDeal[]> {
    try {
      if (activeOnly) {
        return await db.select().from(featuredDeals).where(eq(featuredDeals.isActive, true)).orderBy(desc(featuredDeals.createdAt));
      }
      return await db.select().from(featuredDeals).orderBy(desc(featuredDeals.createdAt));
    } catch (error) {
      console.error("Failed to fetch featured deals with full schema, falling back to basic selection:", error);
      // Fallback to basic columns that are guaranteed to exist to prevent dashboard crash
      const result = await db.execute(sql`
        SELECT id, origin, origin_city, destination, destination_city, price, currency, 
               airline, cabin_class, headline, description, is_active, created_at 
        FROM featured_deals 
        ${activeOnly ? sql`WHERE is_active = true` : sql``}
        ORDER BY created_at DESC
      `);
      return result.rows as any;
    }
  }

  async getFeaturedDeal(id: string): Promise<FeaturedDeal | undefined> {
    const [deal] = await db.select().from(featuredDeals).where(eq(featuredDeals.id, id));
    return deal;
  }

  async createFeaturedDeal(deal: InsertFeaturedDeal): Promise<FeaturedDeal> {
    try {
      const [newDeal] = await db.insert(featuredDeals).values(deal).returning();
      return newDeal;
    } catch (error: any) {
      console.error("Critical failure creating featured deal:", error.message);
      throw new Error(`Failed to create deal: ${error.message}`);
    }
  }

  async updateFeaturedDeal(id: string, updates: Partial<InsertFeaturedDeal>): Promise<FeaturedDeal | undefined> {
    const [updated] = await db.update(featuredDeals).set(updates).where(eq(featuredDeals.id, id)).returning();
    return updated;
  }

  async deleteFeaturedDeal(id: string): Promise<void> {
    await db.delete(featuredDeals).where(eq(featuredDeals.id, id));
  }

  // --- Senior Alerts ---
  async getSeniorAlerts(statusFilter?: string): Promise<SeniorAlert[]> {
    if (statusFilter) {
      return await db.select().from(seniorAlerts).where(eq(seniorAlerts.status, statusFilter)).orderBy(desc(seniorAlerts.createdAt));
    }
    return await db.select().from(seniorAlerts).orderBy(desc(seniorAlerts.createdAt));
  }

  async createSeniorAlert(alert: InsertSeniorAlert): Promise<SeniorAlert> {
    const [newAlert] = await db.insert(seniorAlerts).values(alert).returning();
    return newAlert;
  }

  async updateSeniorAlert(id: string, updates: Partial<InsertSeniorAlert>): Promise<SeniorAlert | undefined> {
    const payload: any = { ...updates };
    if (updates.status === 'resolved') payload.resolvedAt = new Date();
    const [updated] = await db.update(seniorAlerts).set(payload).where(eq(seniorAlerts.id, id)).returning();
    return updated;
  }

  // --- Customer CRM ---
  async createCustomer(customer: InsertCustomer): Promise<Customer> {
    const [c] = await db.insert(customers).values(customer).returning();
    return c;
  }

  async getCustomerByVisitor(visitorId: string): Promise<Customer | undefined> {
    const [c] = await db.select().from(customers).where(eq(customers.visitorId, visitorId));
    return c;
  }

  async updateCustomer(id: string, updates: Partial<InsertCustomer>): Promise<Customer | undefined> {
    const [c] = await db.update(customers).set({ ...updates, updatedAt: new Date() } as any).where(eq(customers.id, id)).returning();
    return c;
  }

  // --- Transactions ---
  async createTransaction(tx: InsertTransaction): Promise<Transaction> {
    const [t] = await db.insert(transactions).values(tx).returning();
    return t;
  }

  async getTransactionsByBooking(bookingId: string): Promise<Transaction[]> {
    return await db.select().from(transactions).where(eq(transactions.bookingId, bookingId)).orderBy(desc(transactions.createdAt));
  }

  // --- Booking Logs ---
  async createBookingLog(log: InsertBookingLog): Promise<BookingLog> {
    const [l] = await db.insert(bookingLogs).values(log).returning();
    return l;
  }

  async getBookingLogs(bookingId: string): Promise<BookingLog[]> {
    return await db.select().from(bookingLogs).where(eq(bookingLogs.bookingId, bookingId)).orderBy(desc(bookingLogs.createdAt));
  }

  // --- Knowledge Base ---
  async createKnowledgeBaseEntry(entry: InsertKnowledgeBaseEntry): Promise<KnowledgeBaseEntry> {
    const [e] = await db.insert(knowledgeBase).values(entry).returning();
    return e;
  }

  async getKnowledgeBaseEntries(category?: string): Promise<KnowledgeBaseEntry[]> {
    if (category) {
      return await db.select().from(knowledgeBase).where(and(eq(knowledgeBase.category, category), eq(knowledgeBase.isActive, true))).orderBy(desc(knowledgeBase.updatedAt));
    }
    return await db.select().from(knowledgeBase).where(eq(knowledgeBase.isActive, true)).orderBy(desc(knowledgeBase.updatedAt));
  }

  async searchKnowledgeBase(query: string, category?: string): Promise<KnowledgeBaseEntry[]> {
    let baseQuery = db.select().from(knowledgeBase).where(
      and(
        sql`${knowledgeBase.question} ILIKE ${'%' + query + '%'} OR ${knowledgeBase.answer} ILIKE ${'%' + query + '%'}`,
        eq(knowledgeBase.isActive, true)
      )
    );

    if (category) {
      // Drizzle handles adding where constraints sequentially if you structure it right, or just one big where.
      baseQuery = db.select().from(knowledgeBase).where(
        and(
          sql`${knowledgeBase.question} ILIKE ${'%' + query + '%'} OR ${knowledgeBase.answer} ILIKE ${'%' + query + '%'}`,
          eq(knowledgeBase.isActive, true),
          eq(knowledgeBase.category, category)
        )
      );
    }

    return await baseQuery.orderBy(desc(knowledgeBase.updatedAt));
  }

  async deleteKnowledgeBaseEntry(id: string): Promise<void> {
    await db.delete(knowledgeBase).where(eq(knowledgeBase.id, id));
  }

  async getCustomers(limit = 100): Promise<Customer[]> {
    return await db.select().from(customers).orderBy(desc(customers.createdAt)).limit(limit);
  }

  async getTransactions(): Promise<Transaction[]> {
    return await db.select().from(transactions).orderBy(desc(transactions.createdAt));
  }

}

export const storage = new DatabaseStorage();
