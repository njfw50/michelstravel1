import type { Express } from "express";
import passport from "passport";
import bcrypt from "bcryptjs";
import { authStorage } from "./storage";
import { isAuthenticated, isGitHubAuthConfigured, isGoogleAuthConfigured } from "./replitAuth";
import { randomBytes, timingSafeEqual } from "crypto";
import { db } from "../../db";
import { customerProfiles, users } from "@shared/models/auth";
import { sanitizeRegistration, missingRegistrationFields, registrationGateMessage, pickLang } from "../../services/registrationGate";
import { eq } from "drizzle-orm";
import { publicUser } from "../../services/accountAccess";

const userLoginAttempts = new Map<string, { count: number; lastAttempt: number }>();

export function registerAuthRoutes(app: Express): void {
  const loginRedirect = (authError?: string) => {
    const params = new URLSearchParams();
    params.set("login", "true");
    if (authError) {
      params.set("authError", authError);
    }
    return `/?${params.toString()}`;
  };

  // ── GET current user ───────────────────────────────────────
  app.get("/api/auth/user", isAuthenticated, async (req: any, res) => {
    try {
      const user = await authStorage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      // Nunca devolver a linha crua: ela inclui passwordHash.
      res.json(publicUser(user as unknown as Record<string, unknown>));
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // ── POST /api/auth/register ────────────────────────────────
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { email, password, firstName, lastName } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email e senha são obrigatórios." });
      }

      // Registro completo obrigatório (ordem presidente 20/dez/2026 21:00):
      // e-mail + telefone com código do país + endereço completo.
      const registration = sanitizeRegistration(req.body || {});
      const missing = missingRegistrationFields(registration);
      if (missing.length > 0) {
        return res.status(400).json({
          message: registrationGateMessage(missing, pickLang(req.body?.language), true),
          code: "registration_incomplete",
          missing,
        });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail));

      if (existing) {
        return res.status(409).json({ message: "Este email já está cadastrado." });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // users não tem firstName/lastName — o nome vive em displayName
      // (antes o nome do cadastro era descartado em silêncio).
      const displayName =
        [firstName, lastName]
          .map((part) => (typeof part === "string" ? part.trim() : ""))
          .filter(Boolean)
          .join(" ") || null;
      const [user] = await db
        .insert(users)
        .values({
          email: normalizedEmail,
          displayName,
          passwordHash,
          phone: registration.phone,
        } as any)
        .returning();

      await db.insert(customerProfiles).values({
        userId: user.id,
        fullName: displayName,
        addressLine1: registration.addressLine1,
        addressLine2: typeof req.body?.addressLine2 === "string" ? req.body.addressLine2.trim().slice(0, 160) || null : null,
        city: registration.city,
        stateProvince: registration.stateProvince,
        postalCode: registration.postalCode,
        country: registration.country,
      } as any);

      req.login(user, (err) => {
        if (err) return res.status(500).json({ message: "Erro ao fazer login." });
        return res
          .status(201)
          .json(publicUser(user as unknown as Record<string, unknown>));
      });
    } catch (error) {
      console.error("Register error:", error);
      res.status(500).json({ message: "Erro ao criar conta." });
    }
  });

  // ── POST /api/login ────────────────────────────────────────
  app.post("/api/login", (req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const attempts = userLoginAttempts.get(clientIp);
    const LOCKOUT_TIME = 15 * 60 * 1000; // 15 minutes

    if (attempts && attempts.count >= 5) {
      const timeRemaining = Date.now() - attempts.lastAttempt;
      if (timeRemaining < LOCKOUT_TIME) {
        return res.status(429).json({ 
          message: `Muitas tentativas de login. Tente novamente em ${Math.ceil((LOCKOUT_TIME - timeRemaining) / 60000)} minutos.`,
          retryAfter: Math.ceil((LOCKOUT_TIME - timeRemaining) / 1000)
        });
      } else {
        userLoginAttempts.delete(clientIp);
      }
    }

    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) return next(err);
      if (!user) {
        const current = userLoginAttempts.get(clientIp) || { count: 0, lastAttempt: 0 };
        userLoginAttempts.set(clientIp, { count: current.count + 1, lastAttempt: Date.now() });
        return res.status(401).json({ message: info?.message || "Credenciais inválidas." });
      }
      
      userLoginAttempts.delete(clientIp);
      req.login(user, (loginErr) => {
        if (loginErr) return next(loginErr);
        return res.json(publicUser(user as unknown as Record<string, unknown>));
      });
    })(req, res, next);
  });

  // ── GET /api/login (redirect for legacy compatibility) ─────
  app.get("/api/login", (req, res) => {
    res.redirect(loginRedirect());
  });

  // ── GET /api/auth/github ───────────────────────────────────
  app.get("/api/auth/github", (req, res, next) => {
    if (!isGitHubAuthConfigured()) {
      return res.redirect(loginRedirect("github_not_configured"));
    }

    passport.authenticate("github", { scope: ["user:email"] })(req, res, next);
  });

  // ── GET /api/auth/github/callback ──────────────────────────
  app.get("/api/auth/github/callback", (req, res, next) => {
    if (!isGitHubAuthConfigured()) {
      return res.redirect(loginRedirect("github_not_configured"));
    }

    passport.authenticate("github", (err: any, user: any, info: { message?: string } | undefined) => {
      if (err) {
        console.error("GitHub auth error:", err);
        return res.redirect(loginRedirect("github_oauth_failed"));
      }

      if (!user) {
        return res.redirect(loginRedirect(info?.message || "github_oauth_failed"));
      }

      req.login(user, (loginErr: unknown) => {
        if (loginErr) {
          console.error("GitHub login session error:", loginErr);
          return res.redirect(loginRedirect("github_oauth_failed"));
        }

        return res.redirect("/");
      });
    })(req, res, next);
  });

  // ── GET /api/auth/providers ────────────────────────────────
  // O diálogo só mostra botão de provedor configurado de verdade
  // (fail-closed: sem credencial nos secrets, sem botão morto).
  app.get("/api/auth/providers", (_req, res) => {
    res.json({ email: true, google: isGoogleAuthConfigured() });
  });

  // ── GET /api/auth/google ───────────────────────────────────
  app.get("/api/auth/google", (req: any, res) => {
    if (!isGoogleAuthConfigured()) {
      return res.redirect(loginRedirect("google_not_configured"));
    }
    const state = randomBytes(24).toString("hex");
    req.session.googleOAuthState = state;
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      redirect_uri: process.env.GOOGLE_CALLBACK_URL!,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  // ── GET /api/auth/google/callback ──────────────────────────
  app.get("/api/auth/google/callback", async (req: any, res) => {
    if (!isGoogleAuthConfigured()) {
      return res.redirect(loginRedirect("google_not_configured"));
    }
    try {
      const expected = String(req.session.googleOAuthState || "");
      const received = String(req.query.state || "");
      delete req.session.googleOAuthState;
      const stateOk =
        expected.length > 0 &&
        expected.length === received.length &&
        timingSafeEqual(Buffer.from(expected), Buffer.from(received));
      const code = typeof req.query.code === "string" ? req.query.code : "";
      if (!stateOk || !code) {
        return res.redirect(loginRedirect("google_oauth_failed"));
      }

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
          redirect_uri: process.env.GOOGLE_CALLBACK_URL!,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) return res.redirect(loginRedirect("google_oauth_failed"));
      const tokens = (await tokenRes.json()) as { access_token?: string };
      if (!tokens.access_token) return res.redirect(loginRedirect("google_oauth_failed"));

      const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!profileRes.ok) return res.redirect(loginRedirect("google_oauth_failed"));
      const profile = (await profileRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      // Só e-mail verificado pelo Google entra/vincula conta.
      if (!profile.email || profile.email_verified !== true) {
        return res.redirect(loginRedirect("google_email_required"));
      }
      const email = profile.email.toLowerCase();

      const [existing] = await db.select().from(users).where(eq(users.email, email));
      const user =
        existing ||
        (
          await db
            .insert(users)
            .values({
              email,
              displayName: profile.name || null,
              profileImageUrl: profile.picture || null,
            } as typeof users.$inferInsert)
            .returning()
        )[0];

      return req.login(user, (err: unknown) => {
        if (err) return res.redirect(loginRedirect("google_oauth_failed"));
        return res.redirect("/");
      });
    } catch (error) {
      console.error("Google auth error:", error);
      return res.redirect(loginRedirect("google_oauth_failed"));
    }
  });

  // ── GET /api/logout ────────────────────────────────────────
  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      res.redirect("/");
    });
  });

  // ── POST /api/logout ───────────────────────────────────────
  app.post("/api/logout", (req, res) => {
    req.logout(() => {
      res.json({ success: true });
    });
  });

  // ── GET /api/callback (legacy Replit callback — redirect) ──
  app.get("/api/callback", (req, res) => {
    res.redirect("/");
  });

  // ── Health check ───────────────────────────────────────────
  app.get("/api/health", async (_req, res) => {
    try {
      // Basic health check is always OK if we reach this point
      const health: any = { status: "ok", timestamp: new Date().toISOString() };
      
      // Optional: check DB connectivity without failing the whole check
      try {
        const { isDatabaseConfigured } = await import("../../db");
        health.database = isDatabaseConfigured() ? "configured" : "missing";
      } catch {}

      res.json(health);
    } catch (err) {
      console.error("Health check internal error:", err);
      res.status(500).json({ status: "error", message: "Health check failed" });
    }
  });
}
