import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useI18n } from "@/lib/i18n";
import { feedEntries, registryEntries, withinHistoryWindow, type BlogEntry } from "@/lib/blog-registry";

type BlogPost = BlogEntry;

/* Blog-histórico (25/dez/2026): o registro versionado
   (client/src/data/blog-posts.json) é a fonte dos posts das redes e
   entra SEMPRE — a API/banco só acrescenta os artigos antigos.
   Antes, sem banco (preview) a lista vinha vazia/500 e na produção
   oscilava 3→0 conforme a carga assíncrona. Agora a lista nunca
   depende só da API: se ela falhar, o registro segura a página.
   Listagem pública: últimos 90 dias. */
export function useBlogPosts() {
  const { language } = useI18n();
  const lang = language || "pt";
  const localInitial = registryEntries()
    .filter((p) => withinHistoryWindow(p.createdAt))
    .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  return useQuery({
    queryKey: [api.blog.list.path, "all", lang, "registry-v1"],
    // Registro local aparece de imediato, mesmo sem API/banco;
    // a busca em seguida só acrescenta o que a API tiver.
    initialData: localInitial,
    initialDataUpdatedAt: 0,
    // O QueryClient global usa staleTime Infinity: sem isto a queryFn
    // nunca roda e um cache vazio de sessão anterior fica para sempre.
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const local = registryEntries();
      let apiPosts: BlogPost[] = [];
      try {
        const res = await fetch(api.blog.list.path, { credentials: "include" });
        if (res.ok) {
          const allPosts = api.blog.list.responses[200].parse(await res.json()) as unknown as BlogPost[];
          const groups = new Map<string, BlogPost[]>();
          for (const post of allPosts) {
            const key = post.coverImage || post.slug;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(post);
          }
          for (const variants of Array.from(groups.values())) {
            const preferred = variants.find((p: BlogPost) => p.language === lang);
            const fallback =
              variants.find((p: BlogPost) => p.language === "en") ||
              variants.find((p: BlogPost) => p.language === "pt") ||
              variants[0];
            const chosen = preferred || fallback;
            apiPosts.push({ ...chosen, category: chosen.category || "artigo" });
          }
        }
      } catch {
        apiPosts = [];
      }

      // Alimentador (sem deploy) vence no mesmo slug; registro é o
      // fallback que nunca deixa o blog vazio se o alimentador cair.
      const feed = await feedEntries();
      const bySlug = new Map<string, BlogPost>();
      for (const p of apiPosts) bySlug.set(p.slug, p);
      for (const p of local) bySlug.set(p.slug, p);
      for (const p of feed) bySlug.set(p.slug, p);

      let result = Array.from(bySlug.values()).filter((p) =>
        withinHistoryWindow(p.createdAt ? new Date(p.createdAt) : null),
      );
      // Registro local nunca some: API vazia/quebrada não apaga o histórico.
      if (result.length === 0 && localInitial.length > 0) result = localInitial;
      result.sort((a, b) => {
        const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return db - da;
      });
      return result;
    },
  });
}

export function useBlogPost(slug: string) {
  const { language } = useI18n();
  const lang = language || "pt";
  return useQuery({
    queryKey: [api.blog.get.path, slug, lang, "registry-v1"],
    queryFn: async () => {
      const fed = (await feedEntries()).find((p) => p.slug === slug);
      if (fed) return fed;
      const local = registryEntries().find((p) => p.slug === slug);
      if (local) return local;
      const url = buildUrl(api.blog.get.path, { slug }) + `?lang=${lang}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch blog post");
      const post = api.blog.get.responses[200].parse(await res.json());
      return { ...post, category: (post as BlogPost).category || "artigo" } as BlogPost;
    },
    enabled: !!slug,
  });
}
