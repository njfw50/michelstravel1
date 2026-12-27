import { useI18n } from "@/lib/i18n";
import { FASE2_PHOTOS } from "@/data/fase2Photos";

// Foto verificada do Wikimedia Commons, com legenda e crédito ao autor
// (exigência das licenças CC BY / CC BY-SA). O crédito liga para a
// página do arquivo no Commons.
export function Fase2PhotoFigure({
  id,
  className = "",
  imgClassName = "w-full h-56 object-cover",
  captionKey,
}: {
  id: string;
  className?: string;
  imgClassName?: string;
  // Legenda alternativa (ex.: panorama compartilhado Surfside/Dockside)
  captionKey?: string;
}) {
  const { t } = useI18n();
  const photo = FASE2_PHOTOS[id];
  if (!photo) return null;
  const caption = t(captionKey || `fase2.photos.${id}.caption`);
  return (
    <figure className={className}>
      <img src={photo.src} alt={caption} className={imgClassName} loading="lazy" />
      <figcaption className="px-3 py-2 bg-slate-50 border-t border-slate-100">
        <span className="block text-xs font-medium text-slate-600 leading-snug">
          {caption}
        </span>
        <a
          href={photo.commons}
          target="_blank"
          rel="noreferrer"
          className="block text-[11px] text-slate-600 hover:text-slate-900 leading-snug mt-0.5"
        >
          {t(`fase2.photos.${id}.credit`)}
        </a>
      </figcaption>
    </figure>
  );
}
