import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Ticket, PhoneCall } from "lucide-react";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import {
  catalogWithoutPrices,
  type UniversalTicketPrice,
} from "@shared/universalTickets";

// Ingressos Universal: dropdowns (categoria/dias/tipo/visitante) revelam
// cartões de preço formados da NOSSA base (/api/universal/tickets),
// alimentada por recotação verificada no fornecedor parceiro. Ingressos datados:
// cartão exibe data de início e data de verificação. Preço vencido
// (>36h) não aparece: "a reconfirmar" (fail-closed no servidor).
// Textos fase2.universal.tickets.* — neutros mínimos, Marcos revisa.

const TYPE_KEYS: Record<string, string> = {
  base: "typeBase",
  "park-to-park": "typeParkToPark",
  epic: "typeEpic",
  promo: "typePromo",
  "base-epic": "typeBaseEpic",
  "p2p-epic": "typeP2pEpic",
  express: "typeExpress",
  "express-unlimited": "typeExpressUnlimited",
};

export default function UniversalTickets() {
  const { t, language } = useI18n();
  const lang = (language === "en" || language === "es" ? language : "pt") as "pt" | "en" | "es";
  const [tickets, setTickets] = useState<UniversalTicketPrice[]>(catalogWithoutPrices());
  const [category, setCategory] = useState("ticket");
  const [days, setDays] = useState("all");
  const [type, setType] = useState("all");
  const [audience, setAudience] = useState("adult");

  useEffect(() => {
    let alive = true;
    fetch("/api/universal/tickets")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.tickets?.length) setTickets(d.tickets);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const inCategory = useMemo(
    () => tickets.filter((x) => x.category === category),
    [tickets, category],
  );
  const dayOptions = useMemo(
    () => [...new Set(inCategory.map((x) => x.days))].sort((a, b) => a - b),
    [inCategory],
  );
  const typeOptions = useMemo(
    () => [...new Set(inCategory.map((x) => x.type))],
    [inCategory],
  );

  const shown = useMemo(
    () =>
      inCategory.filter(
        (x) =>
          (days === "all" || String(x.days) === days) &&
          (type === "all" || x.type === type) &&
          (category === "express" || x.audience === audience),
      ),
    [inCategory, days, type, audience, category],
  );

  const locale = lang === "en" ? "en-US" : lang === "es" ? "es-US" : "pt-BR";
  const money = (v: number, currency: string) =>
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(v);
  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
      new Date(`${iso}T12:00:00Z`),
    );

  // Visual nosso (direção do presidente 23:18): estrutura de seleção
  // parecida com a organização do fornecedor parceiro, ideia e identidade Michel's
  // Travel — painel navy de seleção, cartões champagne, preço herói.
  const selectClass =
    "w-full rounded-[5px] border border-amber-400/50 bg-white px-3 py-3 text-base font-semibold text-slate-950";
  const labelClass = "block text-xs font-black uppercase tracking-widest text-amber-300 mb-2";

  return (
    <section id="ingressos" className="container mx-auto px-4 py-16 scroll-mt-24">
      <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-3 flex items-center gap-3">
        <Ticket className="h-8 w-8 text-amber-600 shrink-0" />
        {t("fase2.universal.tickets.title")}
      </h2>
      <p className="text-lg text-slate-600 leading-relaxed max-w-4xl mb-2">
        {t("fase2.universal.tickets.subtitle")}
      </p>
      <p className="text-sm text-slate-500 mb-1">{t("fase2.universal.tickets.volcano")}</p>
      <p className="text-base font-semibold text-slate-700 mb-8">{t("fase2.universal.tickets.selectionNote")}</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8 rounded-[5px] bg-slate-950 p-4 md:p-6 shadow-lg">
        <div>
          <label className={labelClass} htmlFor="ut-category">{t("fase2.universal.tickets.category")}</label>
          <select
            id="ut-category"
            className={selectClass}
            value={category}
            onChange={(e) => { setCategory(e.target.value); setDays("all"); setType("all"); }}
          >
            <option value="ticket">{t("fase2.universal.tickets.ticket")}</option>
            <option value="express">{t("fase2.universal.tickets.express")}</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="ut-days">{t("fase2.universal.tickets.days")}</label>
          <select id="ut-days" className={selectClass} value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="all">{t("fase2.universal.tickets.days")} — {dayOptions.join("/")}</option>
            {dayOptions.map((d) => (
              <option key={d} value={d}>
                {d} {d === 1 ? t("fase2.universal.tickets.day") : t("fase2.universal.tickets.daysPlural")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="ut-type">{t("fase2.universal.tickets.type")}</label>
          <select id="ut-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">{t("fase2.universal.tickets.type")}</option>
            {typeOptions.map((tp) => (
              <option key={tp} value={tp}>
                {t(`fase2.universal.tickets.${TYPE_KEYS[tp] || tp}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="ut-audience">{t("fase2.universal.tickets.audience")}</label>
          <select
            id="ut-audience"
            className={selectClass}
            value={category === "express" ? "traveler" : audience}
            disabled={category === "express"}
            onChange={(e) => setAudience(e.target.value)}
          >
            {category === "express" ? (
              <option value="traveler">{t("fase2.universal.tickets.traveler")}</option>
            ) : (
              <>
                <option value="adult">{t("fase2.universal.tickets.adult")}</option>
                <option value="child">{t("fase2.universal.tickets.child")}</option>
              </>
            )}
          </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="text-slate-600 text-lg">{t("fase2.universal.tickets.empty")}</p>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {shown.map((ticket) => {
            const label = ticket.name[lang];
            const href = buildWhatsAppHref(
              buildWhatsAppMessage({
                language: lang as any,
                topic: "Universal Orlando Resort",
                details: [
                  label,
                  ticket.parks.map((p) => t(`fase2.universal.tickets.${p}`)).join(" + "),
                  `${t("fase2.universal.tickets.startDate")} ${fmtDate(ticket.startDate)} · ${t("fase2.universal.tickets.useWindow")} ${fmtDate(ticket.validFrom)} ${t("fase2.universal.tickets.and")} ${fmtDate(ticket.validUntil)}`,
                  category === "express"
                    ? t("fase2.universal.tickets.traveler")
                    : t(`fase2.universal.tickets.${ticket.audience}`),
                  ticket.fresh && ticket.priceAmount != null
                    ? `${money(ticket.priceAmount, ticket.currency)} ${t("fase2.universal.tickets.perPerson")} · ${t("fase2.universal.tickets.verifiedTaap")} ${ticket.verifiedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(ticket.verifiedAt)) : ""}`
                    : t("fase2.universal.tickets.reconfirm"),
                ],
              }),
            );
            return (
              <Card key={ticket.id} className="rounded-[5px] border-2 border-amber-500/60 bg-[#FBF7EF] text-slate-950 flex flex-col shadow-md overflow-hidden">
                <div className="bg-slate-950 px-6 py-3 text-amber-300 text-[11px] font-black uppercase tracking-widest">Michel's Travel · Universal Orlando</div>
                <CardContent className="pt-5 flex-1 flex flex-col">
                  <Badge className="bg-amber-500 text-black self-start text-[10px] font-black uppercase mb-3">
                    {ticket.parks.map((p) => t(`fase2.universal.tickets.${p}`)).join(" + ")}
                  </Badge>
                  <h3 className="text-xl font-bold leading-tight mb-2">{label}</h3>
                  <p className="text-sm font-semibold text-slate-600">
                    {category === "express"
                      ? t("fase2.universal.tickets.traveler")
                      : t(`fase2.universal.tickets.${ticket.audience}`)}
                  </p>
                  {ticket.fresh && ticket.priceAmount != null ? (
                    <>
                      <p className="text-5xl font-display font-black tracking-tight mt-2 text-slate-950">
                        {money(ticket.priceAmount, ticket.currency)}
                        <span className="text-base font-semibold text-slate-600">
                          {" "}
                          {t("fase2.universal.tickets.perPerson")}
                        </span>
                      </p>
                      <p className="text-sm text-slate-600 mt-2">
                        {t("fase2.universal.tickets.startDate")} {fmtDate(ticket.startDate)},{" "}
                        {t("fase2.universal.tickets.verifiedTaap")}{" "}
                        {ticket.verifiedAt
                          ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                              new Date(ticket.verifiedAt),
                            )
                          : ""}
                        {ticket.taxesIncluded != null &&
                          ` · ${t(ticket.taxesIncluded ? "fase2.universal.tickets.taxesIn" : "fase2.universal.tickets.taxesOut")}`}
                      </p>
                      <p className="text-sm text-slate-600 mt-1">
                        {t("fase2.universal.tickets.useWindow")} {fmtDate(ticket.validFrom)}{" "}
                        {t("fase2.universal.tickets.and")} {fmtDate(ticket.validUntil)} ·{" "}
                        {t("fase2.universal.tickets.freeCancel")} ·{" "}
                        {t("fase2.universal.tickets.residents")}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-2xl font-display font-black tracking-tight mt-2">
                        {t("fase2.universal.tickets.reconfirm")}
                      </p>
                      <p className="text-sm text-slate-600 mt-2">
                        {t("fase2.universal.tickets.reconfirmNote")}
                      </p>
                    </>
                  )}
                  <a href={href} target="_blank" rel="noreferrer" className="mt-auto pt-6">
                    <Button className="w-full rounded-[5px] bg-amber-500 text-slate-950 py-6 text-sm font-black uppercase tracking-widest hover:bg-amber-400">
                      {t("fase2.universal.tickets.cta")} <PhoneCall className="ml-2 h-4 w-4" />
                    </Button>
                  </a>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
