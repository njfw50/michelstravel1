/* Alimentador do blog (ordem do presidente, 28/dez/2026).
   Objetivo: post/foto entram no alimentador e aparecem no blog SEM
   novo deploy. Leitura pública com cache curto; escrita protegida
   (senha admin existente, JWT admin existente ou chave de gestão do
   conector existente — nenhum segredo novo). Fail-closed: sem
   credencial configurada, escrita recusada; leitura vazia nunca
   apaga o registro versionado (fallback no cliente).
   Este núcleo é puro/testável; o Durable Object (blog-feed.ts) só
   fornece o armazenamento SQLite. */

export interface BlogFeedEnv {
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  CONNECTOR_API_KEYS_JSON?: string;
}

export interface FeedPost {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  category: string;
  excerpt: string;
  body: string[];
  image?: string;
  hasImage?: boolean;
  sourceUrl?: string;
  sourceLabel?: string;
  priceVerifiedAt?: string;
  updatedAt: string;
}

export interface FeedStore {
  list(): Promise<FeedPost[]>;
  get(slug: string): Promise<FeedPost | null>;
  upsert(post: FeedPost, image: { bytes: Uint8Array; type: string } | null): Promise<void>;
  remove(slug: string): Promise<boolean>;
  image(slug: string): Promise<{ bytes: Uint8Array; type: string; updatedAt: string } | null>;
}

export class MemoryFeedStore implements FeedStore {
  private posts = new Map<string, FeedPost>();
  private images = new Map<string, { bytes: Uint8Array; type: string }>();
  async list() { return Array.from(this.posts.values()); }
  async get(slug: string) { return this.posts.get(slug) ?? null; }
  async upsert(post: FeedPost, image: { bytes: Uint8Array; type: string } | null) {
    this.posts.set(post.slug, post);
    if (image) this.images.set(post.slug, image);
    else if (!post.hasImage) this.images.delete(post.slug);
  }
  async remove(slug: string) { this.images.delete(slug); return this.posts.delete(slug); }
  async image(slug: string) {
    const img = this.images.get(slug); const post = this.posts.get(slug);
    return img && post ? { ...img, updatedAt: post.updatedAt } : null;
  }
}

const CATEGORIES = new Set(["promocao", "destino", "experiencias", "pessoal", "betel", "artigo"]);
const HISTORY_START = "2026-12-25"; // não retroativo (ordem 25/dez/2026)
const MAX_IMAGE_BYTES = 1_500_000;

export function validateFeedPost(input: any):
  | { ok: true; post: Omit<FeedPost, "updatedAt">; image: { bytes: Uint8Array; type: string } | null }
  | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "invalid_body" };
  const slug = String(input.slug || "");
  if (!/^[a-z0-9][a-z0-9-]{2,119}$/.test(slug)) return { ok: false, error: "invalid_slug" };
  const title = String(input.title || "").trim();
  if (!title || title.length > 200) return { ok: false, error: "invalid_title" };
  const date = String(input.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < HISTORY_START) return { ok: false, error: "invalid_date" };
  const category = String(input.category || "artigo");
  if (!CATEGORIES.has(category)) return { ok: false, error: "invalid_category" };
  const excerpt = String(input.excerpt || "").trim().slice(0, 500);
  const rawBody = Array.isArray(input.body) ? input.body : String(input.body || "").split(/\n\s*\n/);
  const body = rawBody.map((p: any) => String(p).trim()).filter(Boolean);
  if (body.length === 0 || body.join("").length > 20_000) return { ok: false, error: "invalid_body_text" };
  const sourceUrl = input.sourceUrl ? String(input.sourceUrl) : undefined;
  if (sourceUrl && !/^https:\/\//.test(sourceUrl)) return { ok: false, error: "invalid_source_url" };
  const imageUrl = input.image ? String(input.image) : undefined;
  if (imageUrl && !/^(https:\/\/|\/)/.test(imageUrl)) return { ok: false, error: "invalid_image_url" };

  let image: { bytes: Uint8Array; type: string } | null = null;
  if (input.imageDataUrl) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(input.imageDataUrl));
    if (!m) return { ok: false, error: "invalid_image_data" };
    const bin = atob(m[2]);
    if (bin.length > MAX_IMAGE_BYTES) return { ok: false, error: "image_too_large" };
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    image = { bytes, type: m[1] };
  }
  return {
    ok: true,
    image,
    post: {
      slug, title, date, category, excerpt, body,
      image: image ? undefined : imageUrl,
      hasImage: !!image,
      sourceUrl,
      sourceLabel: input.sourceLabel ? String(input.sourceLabel).slice(0, 120) : undefined,
      priceVerifiedAt: input.priceVerifiedAt ? String(input.priceVerifiedAt).slice(0, 40) : undefined,
    },
  };
}

/* ---- autenticação de escrita (só credenciais já existentes) ---- */

function timingSafeEqualStr(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a); const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i % Math.max(ea.length, 1)] || 0) ^ (eb[i % Math.max(eb.length, 1)] || 0);
  return diff === 0;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function verifyAdminJwt(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
    return payload?.role === "admin" && typeof payload?.exp === "number" && payload.exp * 1000 > Date.now();
  } catch { return false; }
}

async function verifyConnectorKey(key: string, rawRecords: string): Promise<boolean> {
  try {
    const records = JSON.parse(rawRecords);
    if (!Array.isArray(records)) return false;
    for (const r of records) {
      if (!r || typeof r.keyHash !== "string" || typeof r.salt !== "string" || !Array.isArray(r.scopes)) continue;
      if (r.revokedAt) continue;
      if (r.expiresAt && new Date(r.expiresAt).getTime() <= Date.now()) continue;
      if (!r.scopes.includes("admin:read") && !r.scopes.includes("admin:blog")) continue;
      // Mesmo formato do conector existente: sha256(salt + ":" + chave) hex.
      if (timingSafeEqualStr(await sha256Hex(`${r.salt}:${key}`), r.keyHash)) return true;
    }
  } catch { /* fail-closed */ }
  return false;
}

export type WriteAuth = { ok: true } | { ok: false; configured: boolean };

export async function verifyWriteAuth(headers: Headers, env: BlogFeedEnv): Promise<WriteAuth> {
  const configured = !!(env.ADMIN_PASSWORD || env.SESSION_SECRET || env.CONNECTOR_API_KEYS_JSON);
  const password = headers.get("x-admin-password");
  if (password && env.ADMIN_PASSWORD && timingSafeEqualStr(password, env.ADMIN_PASSWORD)) return { ok: true };
  const auth = headers.get("authorization") || "";
  if (auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    if (token.startsWith("mt_") && env.CONNECTOR_API_KEYS_JSON &&
        await verifyConnectorKey(token, env.CONNECTOR_API_KEYS_JSON)) return { ok: true };
    if (!token.startsWith("mt_") && env.SESSION_SECRET &&
        await verifyAdminJwt(token, env.SESSION_SECRET)) return { ok: true };
  }
  return { ok: false, configured };
}

/* ---- handler HTTP do alimentador ---- */

const json = (data: unknown, status = 200, cache = "public, max-age=60, stale-while-revalidate=300") =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
  });

export async function handleFeedRequest(request: Request, env: BlogFeedEnv, store: FeedStore): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/blog-feed\/?/, "");

  if (request.method === "GET" && (path === "" || path === "list")) {
    const posts = (await store.list()).sort((a, b) => b.date.localeCompare(a.date));
    return json({ posts });
  }
  const imageMatch = /^image\/([a-z0-9-]+)$/.exec(path);
  if (request.method === "GET" && imageMatch) {
    const img = await store.image(imageMatch[1]);
    if (!img) return json({ error: "not_found" }, 404, "no-store");
    return new Response(img.bytes, {
      headers: {
        "content-type": img.type,
        "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
        etag: `"${img.updatedAt}"`,
      },
    });
  }
  const postMatch = /^post\/([a-z0-9-]+)$/.exec(path);
  if (request.method === "GET" && postMatch) {
    const post = await store.get(postMatch[1]);
    return post ? json({ post }) : json({ error: "not_found" }, 404, "no-store");
  }

  if (request.method === "POST" && (path === "" || path === "post")) {
    const auth = await verifyWriteAuth(request.headers, env);
    if (!auth.ok) return json(
      { error: auth.configured ? "unauthorized" : "feed_write_not_configured" },
      auth.configured ? 401 : 503, "no-store");
    let input: any;
    try { input = await request.json(); } catch { return json({ error: "invalid_json" }, 400, "no-store"); }
    const valid = validateFeedPost(input);
    if (!valid.ok) return json({ error: valid.error }, 400, "no-store");
    const existing = await store.get(valid.post.slug);
    const post: FeedPost = {
      ...valid.post,
      // Atualizar texto sem reenviar foto mantém a foto já alimentada.
      hasImage: valid.image ? true : (input.image ? false : !!existing?.hasImage),
      image: valid.image ? undefined : (valid.post.image ?? (existing?.hasImage ? undefined : existing?.image)),
      updatedAt: new Date().toISOString(),
    };
    await store.upsert(post, valid.image);
    return json({ ok: true, post }, 201, "no-store");
  }

  if (request.method === "DELETE" && postMatch) {
    const auth = await verifyWriteAuth(request.headers, env);
    if (!auth.ok) return json(
      { error: auth.configured ? "unauthorized" : "feed_write_not_configured" },
      auth.configured ? 401 : 503, "no-store");
    const removed = await store.remove(postMatch[1]);
    return json({ ok: removed }, removed ? 200 : 404, "no-store");
  }

  return json({ error: "not_found" }, 404, "no-store");
}
