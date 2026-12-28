/* Registro central do blog-histórico (ordem do presidente 25/dez/2026).
   Fonte: client/src/data/blog-posts.json — versionado no repo, sem
   depender do banco (o preview sem DB mostrava o blog vazio e a
   produção oscilava 3→0 na carga assíncrona da API).
   NÃO retroativo: só posts a partir de 25/dez/2026.
   Listagem pública: últimos 90 dias (3 meses). Mais antigo continua
   no arquivo, fora da listagem. */
import registry from "@/data/blog-posts.json";

export type BlogCategory = "promocao" | "destino" | "experiencias" | "pessoal" | "betel" | "artigo";

export interface RegistryPost {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  category: BlogCategory;
  excerpt: string;
  body: string | string[]; // posts de 26/dez vieram como texto puro — aceitar os dois
  image?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  priceVerifiedAt?: string;
}

export interface BlogEntry {
  id: number;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImage: string | null;
  language: string;
  isPublished: boolean | null;
  createdAt: Date | null;
  category: BlogCategory;
  sourceUrl?: string;
  sourceLabel?: string;
  priceVerifiedAt?: string;
}

export const BLOG_HISTORY_DAYS = 90;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* Causa raiz do /blog vazio (26/dez/2026): 3 posts entraram com
   body como STRING (não array) e p.body.map lançava TypeError,
   derrubando a lista inteira. Agora: normaliza string|array e um
   post inválido é pulado sozinho — nunca derruba os vizinhos.
   Fail-closed: sem slug/título/data válida, fora; antes de
   25/dez/2026, fora (não retroativo). */
const BLOG_HISTORY_START = "2026-12-25";

function bodyParagraphs(body: RegistryPost["body"]): string[] {
  if (Array.isArray(body)) return body.filter((x) => typeof x === "string" && x.trim());
  if (typeof body === "string") return body.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  return [];
}

/* Normaliza um post do registro OU do alimentador (mesmo formato).
   Post inválido retorna null sozinho — nunca derruba os vizinhos. */
export function normalizeRegistryPost(p: RegistryPost, i: number): BlogEntry | null {
  try {
    if (!p?.slug || !p?.title || !/^\d{4}-\d{2}-\d{2}$/.test(p.date || "")) return null;
    if (p.date < BLOG_HISTORY_START) return null;
    const createdAt = new Date(`${p.date}T12:00:00`);
    if (Number.isNaN(createdAt.getTime())) return null;
    return {
      id: -1000 - i,
      title: p.title,
      slug: p.slug,
      content: bodyParagraphs(p.body).map((para) => `<p>${escapeHtml(para)}</p>`).join("\n"),
      excerpt: p.excerpt || null,
      coverImage: p.image || null,
      language: "pt",
      isPublished: true,
      createdAt,
      category: p.category || "artigo",
      sourceUrl: p.sourceUrl,
      sourceLabel: p.sourceLabel,
      priceVerifiedAt: p.priceVerifiedAt,
    };
  } catch {
    return null;
  }
}

export function registryEntries(): BlogEntry[] {
  const posts = ((registry as { posts: RegistryPost[] }).posts || []) as RegistryPost[];
  return posts
    .map((p, i) => normalizeRegistryPost(p, i))
    .filter((e): e is BlogEntry => !!e);
}

/* Alimentador do blog (28/dez/2026): posts alimentados sem deploy,
   lidos de /api/blog-feed (cache curto). Foto alimentada é servida
   pelo próprio alimentador. Falha/vazio = [] e o registro segura. */
export async function feedEntries(): Promise<BlogEntry[]> {
  try {
    const res = await fetch("/api/blog-feed");
    if (!res.ok) return [];
    const data = await res.json();
    const posts = Array.isArray(data?.posts) ? data.posts : [];
    return posts
      .map((p: any, i: number) =>
        normalizeRegistryPost(
          { ...p, image: p?.hasImage ? `/api/blog-feed/image/${p.slug}` : p?.image },
          5000 + i,
        ),
      )
      .filter((e: BlogEntry | null): e is BlogEntry => !!e);
  } catch {
    return [];
  }
}

export function withinHistoryWindow(date: Date | null, now = new Date()): boolean {
  if (!date || Number.isNaN(date.getTime())) return false;
  const cutoff = now.getTime() - BLOG_HISTORY_DAYS * 24 * 60 * 60 * 1000;
  // Post datado nunca aparece antes da data (tolerância: o próprio dia).
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime();
  return date.getTime() >= cutoff && date.getTime() <= endOfToday;
}
