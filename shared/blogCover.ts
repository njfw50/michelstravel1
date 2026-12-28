/* Capas do blog — fonte única (Código Canônico, item 5 do lote
   22/dez/2026). Causa raiz das capas trocadas (vigia 21/dez 20:03:
   Disney=mãos/teclado, Universal=Santorini, combinado=tênis): cada
   camada tinha a sua associação — seed gravava uma URL, o cliente
   corrigia por cima com outra foto e o SEO servia a imagem padrão.
   Agora seed, lista, artigo e SEO leem daqui: tema conhecido tem
   capa local verificada; fora dos temas, vale a capa gravada do
   artigo (nunca foto de outro destino como se fosse o tema). */
export const BLOG_COVER_DISNEY = "/images/pacotes/orlando.jpg"; // castelo Disney (foto local verificada)
export const BLOG_COVER_UNIVERSAL = "/images/blog/universal-globe.jpg"; // globo Universal verificado
export const BLOG_COVER_ORLANDO = "/images/blog/orlando-coaster.jpg"; // montanha-russa de Orlando (Disney+Universal)

export interface BlogCoverPost {
  slug?: string | null;
  title?: string | null;
  coverImage?: string | null;
}

/** Capa canônica pelo tema do slug/título; null fora dos temas. */
export function blogThemeCover(slugOrTitle: string): string | null {
  const key = slugOrTitle.toLowerCase();
  const disney = key.includes("disney");
  const universal = key.includes("universal");
  if (disney && universal) return BLOG_COVER_ORLANDO;
  if (disney) return BLOG_COVER_DISNEY;
  if (universal) return BLOG_COVER_UNIVERSAL;
  return null;
}

export function blogCoverFor(post: BlogCoverPost): string | null {
  return (
    blogThemeCover(`${post.slug ?? ""} ${post.title ?? ""}`) ??
    post.coverImage ??
    null
  );
}
