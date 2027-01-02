/**
 * auth.ts — session-based authentication for standard Node hosts
 * Uses email/password plus optional GitHub OAuth on top of Express sessions.
 */
import passport from "passport";
import { Strategy as GitHubStrategy, type Profile as GitHubProfile } from "passport-github2";
import { Strategy as LocalStrategy } from "passport-local";
import session from "express-session";
import connectPg from "connect-pg-simple";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { authStorage } from "./storage";
import { db } from "../../db";
import { users } from "@shared/models/auth";
import { eq } from "drizzle-orm";

interface GitHubEmail {
  value?: string;
  verified?: boolean;
  primary?: boolean;
}

function isGitHubEmail(value: unknown): value is GitHubEmail {
  return typeof value === "object" && value !== null;
}

function getVerifiedGitHubEmail(profile: GitHubProfile): string | null {
  const emails = Array.isArray(profile.emails)
    ? (profile.emails as GitHubEmail[]).filter(isGitHubEmail)
    : [];

  const primaryVerified = emails.find((email) => email.primary && email.verified && email.value);
  if (primaryVerified?.value) {
    return primaryVerified.value.toLowerCase();
  }

  const fallbackVerified = emails.find((email) => email.verified && email.value);
  if (fallbackVerified?.value) {
    return fallbackVerified.value.toLowerCase();
  }

  return null;
}

function splitGitHubName(profile: GitHubProfile): { firstName: string | null; lastName: string | null } {
  const rawName = profile.displayName?.trim() || profile.username?.trim() || "";
  if (!rawName) {
    return { firstName: null, lastName: null };
  }

  const parts = rawName.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: null };
  }

  return {
    firstName: parts[0] || null,
    lastName: parts.slice(1).join(" ") || null,
  };
}

function getGitHubProfileImage(profile: GitHubProfile): string | null {
  const photo = Array.isArray(profile.photos) ? profile.photos[0]?.value : null;
  return photo || null;
}

/* Google OAuth (lote 26/dez/2026): nunca foi ligado. Código pronto
   atrás de flag de configuração — sem as três variáveis nos
   secrets (tela segura, nunca pelo chat), a rota responde
   "não configurado" e o botão nem aparece no diálogo. */
export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CALLBACK_URL
  );
}

export function isGitHubAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET &&
      process.env.GITHUB_CALLBACK_URL
  );
}

// ── Session setup ────────────────────────────────────────────
// Singleton (reaudit Léo 31/dez/2026): MemoryStore e segredo efêmero
// são por boot, nunca por chamada — duas instâncias = login some.
let cachedSessionStore: session.Store | undefined;
let cachedEphemeralSecret: string | undefined;

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  // Preview sem banco (31/dez/2026): sem DATABASE_URL o store Postgres
  // derrubava toda página com cookie de sessão válido (500 JSON),
  // enquanto health/sem-cookie respondia 200. Sem banco, sessão em
  // memória: página abre e login sandbox funciona, mas não persiste
  // entre restarts do container. Com DATABASE_URL (produção), store
  // Postgres exatamente como antes.
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
  let databaseUrl: string | undefined;
  if (rawDatabaseUrl && !/^(undefined|null)$/i.test(rawDatabaseUrl)) {
    try {
      const parsed = new URL(rawDatabaseUrl);
      if (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") {
        databaseUrl = rawDatabaseUrl;
      }
    } catch {
      databaseUrl = undefined;
    }
  }
  if (!cachedSessionStore) {
    const pgStore = connectPg(session);
    cachedSessionStore = databaseUrl
      ? new pgStore({
          conString: databaseUrl,
          createTableIfMissing: true,
          ttl: sessionTtl,
          tableName: "sessions",
        })
      : new session.MemoryStore();
    if (!databaseUrl) {
      console.warn(
        "[AUTH] DATABASE_URL ausente/inválida: sessões em memória (preview sem banco); login não persiste entre restarts.",
      );
    }
  }
  const sessionStore = cachedSessionStore;

  const isProduction = process.env.NODE_ENV === "production";

  // Sem SESSION_SECRET, segredo efêmero por boot — nunca um fallback
  // fixo conhecido do código-fonte (cookie forjável). Cookie antigo
  // invalida e a página abre deslogada, sem 500.
  if (!process.env.SESSION_SECRET && !cachedEphemeralSecret) {
    cachedEphemeralSecret = randomBytes(32).toString("hex");
    console.warn(
      "[AUTH] SESSION_SECRET ausente: segredo efêmero por boot; sessões não persistem entre restarts.",
    );
  }
  const secret = process.env.SESSION_SECRET || cachedEphemeralSecret!;

  return session({
    secret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? ("none" as const) : ("lax" as const),
      maxAge: sessionTtl,
    },
  });
}

// ── Passport local strategy ──────────────────────────────────
passport.use(
  new LocalStrategy(
    { usernameField: "email", passwordField: "password" },
    async (email, password, done) => {
      try {
        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.email, email.trim().toLowerCase()));

        if (!user) {
          return done(null, false, { message: "Email ou senha incorretos." });
        }

        const passwordHash = (user as any).passwordHash;
        if (!passwordHash) {
          return done(null, false, { message: "Conta sem senha configurada." });
        }

        const valid = await bcrypt.compare(password, passwordHash);
        if (!valid) {
          return done(null, false, { message: "Email ou senha incorretos." });
        }

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }
  )
);

if (isGitHubAuthConfigured()) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
        callbackURL: process.env.GITHUB_CALLBACK_URL!,
        scope: ["user:email"],
        userAgent: "www.michelstravel.com",
        allRawEmails: true,
      },
      async (
        _accessToken: string,
        _refreshToken: string,
        profile: GitHubProfile,
        done: (err: Error | null, user?: unknown, info?: { message?: string }) => void
      ) => {
        try {
          const githubId = profile.id;
          const githubUsername = profile.username || null;
          const email = getVerifiedGitHubEmail(profile);

          if (!email) {
            return done(null, false, { message: "github_email_required" });
          }

          const { firstName, lastName } = splitGitHubName(profile);
          const profileImageUrl = getGitHubProfileImage(profile);

          const [existingByGitHubId] = await db
            .select()
            .from(users)
            .where(eq(users.githubId, githubId));

          if (existingByGitHubId) {
            const [updatedByGitHubId] = await db
              .update(users)
              .set({
                email: existingByGitHubId.email || email,
                githubUsername,
                profileImageUrl: existingByGitHubId.profileImageUrl || profileImageUrl,
                displayName: existingByGitHubId.displayName || `${firstName || ''} ${lastName || ''}`.trim(),
                updatedAt: new Date(),
              })
              .where(eq(users.id, existingByGitHubId.id))
              .returning();

            return done(null, updatedByGitHubId);
          }

          const [existingByEmail] = await db
            .select()
            .from(users)
            .where(eq(users.email, email));

          if (existingByEmail) {
            const [linkedUser] = await db
              .update(users)
              .set({
                githubId,
                githubUsername,
                profileImageUrl: existingByEmail.profileImageUrl || profileImageUrl,
                displayName: existingByEmail.displayName || `${firstName || ''} ${lastName || ''}`.trim(),
                updatedAt: new Date(),
              })
              .where(eq(users.id, existingByEmail.id))
              .returning();

            return done(null, linkedUser);
          }

          const [newUser] = await db
            .insert(users)
            .values({
              email,
              displayName: `${firstName || ''} ${lastName || ''}`.trim(),
              profileImageUrl,
              githubId,
              githubUsername,
            } as typeof users.$inferInsert)
            .returning();

          return done(null, newUser);
        } catch (err) {
          return done(err as Error);
        }
      }
    )
  );
}

passport.serializeUser((user: any, cb) => cb(null, user.id));
passport.deserializeUser(async (id: string, cb) => {
  try {
    const user = await authStorage.getUser(id);
    if (!user) return cb(null, null);
    // req.user nunca carrega o hash — ele só é lido na estratégia local.
    const { passwordHash: _passwordHash, ...safeUser } = user as typeof user & {
      passwordHash?: string | null;
    };
    cb(null, safeUser);
  } catch (err) {
    cb(err);
  }
});

// ── Paths that skip session middleware ───────────────────────
// P0 2026-12-12: "/api/bookings" NÃO pode ser stateless — sem sessão,
// req.user é sempre undefined: reserva criada logado nascia sem dono
// (userId nulo), Minhas Viagens nunca listava e o cancelamento do dono
// era negado enquanto reserva de hóspede ficava aberta a qualquer um.
const STATELESS_PATHS = [
  "/api/stripe-key",
  "/api/stripe/webhook",
  "/api/flights",
  "/api/places",
  "/api/chatbot",
  "/api/blog",
  "/api/settings",
  "/api/test-mode",
  "/api/flight-board",
  "/api/airlines",
  "/api/airports",
  "/api/aircraft",
  "/api/admin-app",
  "/api/admin/chatbot",
  "/api/live-sessions",
  "/sitemap.xml",
  "/robots.txt",
];

function isStatelessPath(path: string): boolean {
  // Checkout direto de voo (prebook/book) fica sob /api/flights, mas
  // compra exige sessão: sem isto req.user é sempre undefined e o
  // gate de cadastro barra até quem está logado com perfil completo.
  if (path.startsWith("/api/flights/direct/")) return false;
  if (path.startsWith("/api/live-sessions/admin")) return false;
  if (path.startsWith("/api/admin/")) return false;
  return STATELESS_PATHS.some(
    (sp) =>
      path === sp ||
      path.startsWith(sp + "/") ||
      path.startsWith(sp + "?")
  );
}

// ── setupAuth ────────────────────────────────────────────────
export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);

  const sessionMiddleware = getSession();
  const passportInit = passport.initialize();
  const passportSession = passport.session();

  app.use((req, res, next) => {
    if (isStatelessPath(req.path)) return next();
    sessionMiddleware(req, res, next);
  });
  app.use((req, res, next) => {
    if (isStatelessPath(req.path)) return next();
    passportInit(req, res, next);
  });
  app.use((req, res, next) => {
    if (isStatelessPath(req.path)) return next();
    passportSession(req, res, next);
  });
}

// ── isAuthenticated middleware ───────────────────────────────
export const isAuthenticated: RequestHandler = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  return res.status(401).json({ message: "Unauthorized" });
};
