/* Alimentador do blog — Durable Object SQLite (preview fase0 primeiro).
   Post/foto entram aqui e aparecem no blog sem novo deploy; o Worker
   intercepta /api/blog-feed* antes do container. Produção só recebe
   isto em lote aprovado separado (branch própria). */
import { DurableObject } from "cloudflare:workers";
import {
  handleFeedRequest,
  type BlogFeedEnv,
  type FeedPost,
  type FeedStore,
} from "./blog-feed-core";

export interface BlogFeedBindingEnv extends BlogFeedEnv {
  BLOG_FEED?: DurableObjectNamespace<BlogFeed>;
}

class SqlFeedStore implements FeedStore {
  constructor(private sql: SqlStorage) {
    this.sql.exec(
      `CREATE TABLE IF NOT EXISTS blog_feed_posts (
         slug TEXT PRIMARY KEY,
         data TEXT NOT NULL,
         image BLOB,
         image_type TEXT
       )`,
    );
  }
  async list(): Promise<FeedPost[]> {
    const rows = this.sql.exec("SELECT data FROM blog_feed_posts").toArray() as any[];
    const posts: FeedPost[] = [];
    for (const row of rows) {
      try { posts.push(JSON.parse(row.data)); } catch { /* post quebrado não derruba a lista */ }
    }
    return posts;
  }
  async get(slug: string): Promise<FeedPost | null> {
    const rows = this.sql.exec("SELECT data FROM blog_feed_posts WHERE slug = ?", slug).toArray() as any[];
    if (!rows.length) return null;
    try { return JSON.parse(rows[0].data); } catch { return null; }
  }
  async upsert(post: FeedPost, image: { bytes: Uint8Array; type: string } | null): Promise<void> {
    if (image) {
      this.sql.exec(
        `INSERT INTO blog_feed_posts (slug, data, image, image_type) VALUES (?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET data = excluded.data, image = excluded.image, image_type = excluded.image_type`,
        post.slug, JSON.stringify(post), image.bytes, image.type,
      );
    } else if (post.hasImage) {
      // Atualização de texto mantendo a foto existente.
      this.sql.exec(
        `INSERT INTO blog_feed_posts (slug, data) VALUES (?, ?)
         ON CONFLICT(slug) DO UPDATE SET data = excluded.data`,
        post.slug, JSON.stringify(post),
      );
    } else {
      this.sql.exec(
        `INSERT INTO blog_feed_posts (slug, data, image, image_type) VALUES (?, ?, NULL, NULL)
         ON CONFLICT(slug) DO UPDATE SET data = excluded.data, image = NULL, image_type = NULL`,
        post.slug, JSON.stringify(post),
      );
    }
  }
  async remove(slug: string): Promise<boolean> {
    const before = await this.get(slug);
    if (!before) return false;
    this.sql.exec("DELETE FROM blog_feed_posts WHERE slug = ?", slug);
    return true;
  }
  async image(slug: string) {
    const rows = this.sql.exec(
      "SELECT data, image, image_type FROM blog_feed_posts WHERE slug = ?", slug,
    ).toArray() as any[];
    if (!rows.length || !rows[0].image) return null;
    let updatedAt = "";
    try { updatedAt = JSON.parse(rows[0].data).updatedAt || ""; } catch { /* etag vazio */ }
    const raw = rows[0].image;
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    return { bytes, type: rows[0].image_type || "image/jpeg", updatedAt };
  }
}

export class BlogFeed extends DurableObject<BlogFeedBindingEnv> {
  private store: SqlFeedStore;
  constructor(ctx: DurableObjectState, env: BlogFeedBindingEnv) {
    super(ctx, env);
    this.store = new SqlFeedStore(ctx.storage.sql);
  }
  async fetch(request: Request): Promise<Response> {
    return handleFeedRequest(request, this.env, this.store);
  }
}

/** Retorna null quando a rota não é do alimentador (segue p/ container). */
export async function handleBlogFeed(
  request: Request,
  env: BlogFeedBindingEnv,
): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (pathname !== "/api/blog-feed" && !pathname.startsWith("/api/blog-feed/")) return null;
  if (!env.BLOG_FEED) {
    // Sem binding (ex.: produção antes do lote): leitura vazia honesta,
    // cliente mantém o registro versionado; escrita fail-closed.
    if (request.method === "GET") {
      return new Response(JSON.stringify({ posts: [] }), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=60" },
      });
    }
    return new Response(JSON.stringify({ error: "feed_not_configured" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  const stub = env.BLOG_FEED.get(env.BLOG_FEED.idFromName("blog-feed"));
  return stub.fetch(request);
}
