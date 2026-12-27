/* ────────────────────────────────────────────────────────────────────
   HumanPresenceBlock — presença humana (Fase 2, H1).
   Quem cuida, canal, caminho p/ o presidente. Sem promessa
   inventada: respondemos no horário de atendimento e a MIA responde
   na hora no site (texto do Marcos, auditoria 12/dez/2026 — saiu o
   "Tempo de resposta: a confirmar"). Sem selo, sem "24/7".
   ──────────────────────────────────────────────────────────────────── */
import { MessageCircle, User } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { AGENCY_PHONE_DISPLAY, buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

export function HumanPresenceBlock() {
  const { t, language } = useI18n();
  const lang = (language || "pt") as ContactLanguage;
  const presidentHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      language: lang,
      topic: t("fase2.human.cta_contact"),
      details: [t("fase2.human.desc")],
    }),
  );
  const whatsappHref = buildWhatsAppHref(
    buildWhatsAppMessage({ language: lang, topic: t("fase2.human.title"), details: [] }),
  );

  return (
    <div className="mt-6 rounded-[24px] border border-[#101E42]/10 bg-white p-6 shadow-[0_16px_36px_rgba(15,23,42,0.06)] md:p-8">
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0B1B3A] text-[#E8B65D]">
            <User className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-lg font-extrabold tracking-tight text-[#101E42]">
              {t("fase2.human.title")}
            </h3>
            <p className="mt-1 max-w-xl text-[14px] font-medium leading-relaxed text-[#3D4A6B]">
              {t("fase2.human.desc")}
            </p>
            <p className="mt-2 text-[13px] font-bold leading-relaxed text-[#101E42]">
              {t("fase2.human.who")}
            </p>
            <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#6B7594]">
              {t("fase2.human.channel")}: {AGENCY_PHONE_DISPLAY} · {t("fase2.human.response")}
            </p>
            <p className="mt-1 text-[12px] font-medium leading-relaxed text-[#6B7594]">
              {t("fase2.human.note")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
          <a
            href={presidentHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#0B1B3A] px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-105 active:scale-95"
          >
            <MessageCircle className="h-4 w-4" />
            {t("fase2.human.cta_contact")}
          </a>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-[#101E42]/15 bg-white px-6 text-[12px] font-extrabold uppercase tracking-widest text-[#101E42] transition-transform hover:scale-105 active:scale-95"
          >
            {t("fase2.human.cta_whatsapp")}
          </a>
        </div>
      </div>
    </div>
  );
}
