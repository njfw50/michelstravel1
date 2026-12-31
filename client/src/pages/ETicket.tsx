import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useQuery } from "@tanstack/react-query";
import { useParams, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertCircle, Plane, Printer, MapPin, Calendar, Clock,
  Luggage, Briefcase, ShieldCheck, MessageCircle, Sparkles, BadgeCheck,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { JourneyHeader } from "@/components/JourneyHeader";
import { openMia } from "@/components/MiaDock";
import { miaBookingState, miaBookingTextKey } from "@/lib/mia-booking-status";
import ETicketPrint from "@/components/ETicketPrint";

/* Bilhete na jornada única (correção 21/dez/2026, foto do presidente):
   botão branco vazio, número de bilhete falso ("1" da companhia de
   teste), logo em caixinha, tela simples desconectada. Agora: royal
   denso, progresso da jornada no passo 7, MIA dentro do fluxo, código
   MT da agência separado do localizador (PNR) da companhia, número de
   bilhete só quando é número real — sem número real, nenhum número. */

const AIRLINE_MANAGE: Record<string, string> = {
  AA: "https://www.aa.com/reservation/view/find-your-reservation",
  UA: "https://www.united.com/en/us/manageres/mytrips",
  DL: "https://www.delta.com/my-trips/search",
  B6: "https://www.jetblue.com/manage-flights",
  AS: "https://www.alaskaair.com/booking/reservation-lookup",
  WN: "https://www.southwest.com/air/manage-reservation/",
  F9: "https://www.flyfrontier.com/my-trips/",
  NK: "https://www.spirit.com/my-trips",
  TP: "https://www.flytap.com/en-us/manage-booking",
  LA: "https://www.latamairlines.com/us/en/my-trips",
  G3: "https://www.voegol.com.br/en/manage-my-booking",
  AD: "https://www.voeazul.com.br/us/en/my-reservations",
  CM: "https://www.copaair.com/en/web/us/manage-your-booking",
  AV: "https://www.avianca.com/us/en/manage-your-booking/",
};

/* Número de bilhete eletrônico real tem 10+ dígitos. O documento da
   companhia de teste devolve "1" — isso nunca aparece pro cliente. */
export function realTicketNumbers(raw: unknown): string[] {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d{10,}$/.test(s.replace(/[\s-]/g, "")));
}

/* Lote 3 (21/dez/2026): selo de status honesto, sem URL crua da
   companhia na tela, total só é "pago" com pagamento confirmado. */
const ETICKET_L = {
  pt: {
    paid_pending: "Pagamento confirmado — emissão pendente", awaiting: "Aguardando confirmação",
    attention: "Precisa de atenção", total_booking: "Total da reserva",
    manage_airline: "Gerenciar na companhia aérea",
    need_email_title: "Confirme sua reserva",
    need_email_desc: "Para sua segurança, informe o e-mail usado na compra para ver o bilhete.",
    email_placeholder: "E-mail da compra", view_ticket: "Ver meu bilhete",
  },
  en: {
    paid_pending: "Payment confirmed — issuance pending", awaiting: "Awaiting confirmation",
    attention: "Needs attention", total_booking: "Booking total",
    manage_airline: "Manage on the airline website",
    need_email_title: "Confirm your booking",
    need_email_desc: "For your security, enter the email used for the purchase to view the ticket.",
    email_placeholder: "Purchase email", view_ticket: "View my ticket",
  },
  es: {
    paid_pending: "Pago confirmado — emisión pendiente", awaiting: "Esperando confirmación",
    attention: "Necesita atención", total_booking: "Total de la reserva",
    manage_airline: "Gestionar en la aerolínea",
    need_email_title: "Confirme su reserva",
    need_email_desc: "Por su seguridad, informe el correo usado en la compra para ver el billete.",
    email_placeholder: "Correo de la compra", view_ticket: "Ver mi billete",
  },
} as const;

export default function ETicket() {
  const { reference } = useParams<{ reference: string }>();
  const searchString = useSearch();
  const email = new URLSearchParams(searchString).get("email");
  const { t, language } = useI18n();
  const L = ETICKET_L[language] || ETICKET_L.pt;
  const [emailInput, setEmailInput] = useState("");
  const dateLocale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";

  const { data: booking, isLoading, isError } = useQuery<any>({
    queryKey: ["/api/bookings/lookup", reference, email],
    queryFn: async () => {
      const res = await fetch(`/api/bookings/lookup?reference=${encodeURIComponent(reference || "")}&email=${encodeURIComponent(email || "")}`);
      if (!res.ok) throw new Error("Failed to load booking");
      return res.json();
    },
    enabled: !!reference && !!email,
  });

  /* Hooks SEMPRE no topo, antes de qualquer return condicional
     (defeito MT-47V4BL, 21/dez/2026). */
  const fdTop = booking?.flightData || {};
  const slicesTop = Array.isArray(fdTop.slices) ? fdTop.slices : [];
  const firstSegmentTop = slicesTop[0]?.segments?.[0];
  const flightLabelTop = firstSegmentTop?.flightNumber || fdTop.flightNumber || "";
  const carrierCodeTop = (firstSegmentTop?.carrierCode || fdTop.carrierCode || String(flightLabelTop).slice(0, 2) || "").toUpperCase();
  const manageUrlTop = AIRLINE_MANAGE[carrierCodeTop] || null;
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!manageUrlTop) { setQrDataUrl(null); return; }
    QRCode.toDataURL(manageUrlTop, { width: 220, margin: 1 }).then(setQrDataUrl).catch(() => setQrDataUrl(null));
  }, [manageUrlTop]);

  if (isLoading) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-3xl space-y-4 rounded-[5px] border border-white/10 bg-[#0a1f4d] p-8">
          <Skeleton className="h-12 w-1/3 mx-auto bg-white/10" />
          <Skeleton className="h-64 w-full bg-white/10" />
          <Skeleton className="h-24 w-full bg-white/10" />
        </div>
      </div>
    );
  }

  if (!email) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center rounded-[5px] border border-white/10 bg-[#0a1f4d] p-8">
          <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-20 w-20 object-contain mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2 text-white">{L.need_email_title}</h2>
          <p className="text-blue-200 mb-6">{L.need_email_desc}</p>
          <input value={emailInput} onChange={(e) => setEmailInput(e.target.value)} type="email"
            placeholder={L.email_placeholder} data-testid="input-eticket-email"
            className="w-full rounded-[5px] px-3 py-3 text-gray-900 mb-3" />
          <Button className="w-full rounded-[5px] bg-amber-400 text-[#0a1f4d] font-black" data-testid="button-eticket-email"
            onClick={() => {
              const em = emailInput.trim();
              if (!em || !reference) return;
              window.location.href = `/eticket/${encodeURIComponent(reference)}?email=${encodeURIComponent(em)}`;
            }}>
            {L.view_ticket}
          </Button>
        </div>
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center rounded-[5px] border border-white/10 bg-[#0a1f4d] p-8">
          <AlertCircle className="h-12 w-12 text-amber-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2 text-white">{t("eticket.not_found_title")}</h2>
          <p className="text-blue-200 mb-6">{t("eticket.not_found_desc")}</p>
          <a href="https://wa.me/18623501161" target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-[5px] bg-[#ff6b5e] px-5 py-3 font-black text-white">
            <MessageCircle className="h-5 w-5" /> WhatsApp (862) 350-1161
          </a>
        </div>
      </div>
    );
  }

  const fd = booking.flightData || {};
  const slices = Array.isArray(fd.slices) ? fd.slices : [];
  const pnr = (booking as any).bookingReference || booking.duffelBookingReference || null;
  const ticketNumbers = realTicketNumbers(booking.ticketNumber);
  const passengerNames = (Array.isArray(booking.passengerDetails) ? booking.passengerDetails : [])
    .map((p: any) => `${p.givenName || ""} ${p.familyName || ""}`.trim())
    .filter(Boolean);
  const surname = ((booking.passengerDetails || [])[0]?.familyName || "").toUpperCase();
  const baggages: any[] = fd.passengers?.[0]?.baggages || slices[0]?.baggages || [];
  const checkedQty = baggages.filter((b) => b.type === "checked").reduce((n, b) => n + (b.quantity || 0), 0);
  const carryQty = baggages.filter((b) => b.type === "carry_on").reduce((n, b) => n + (b.quantity || 0), 0);
  const conditions = fd.conditions || {};
  const fmtDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString(dateLocale, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "—";
  const fmtTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" }) : "—";
  const fmtDuration = (iso?: string | null) => {
    const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso || "");
    if (!m) return null;
    return `${m[1] || 0}h${String(m[2] || 0).padStart(2, "0")}`;
  };

  return (
    <>
    {/* Tela: jornada única. Papel: documento próprio de impressão
        (ETicketPrint) — nunca cópia do formato gráfico da tela. */}
    <div className="mt-journey min-h-screen py-6 px-3 sm:px-4 print:hidden">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="print:hidden">
          <JourneyHeader step={7} />
        </div>

        {/* Ação única: imprimir e PDF são o mesmo documento próprio
            (ETicketPrint) — um só botão (ordem presidente 21/dez/2026). */}
        <div className="flex flex-wrap justify-between items-center gap-3 print:hidden">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">{t("eticket.title")}</h1>
            <p className="text-sm text-blue-200">{t("eticket.subtitle")}</p>
          </div>
          <div className="flex gap-3">
            <Button onClick={() => window.print()} data-testid="btn-eticket-print"
              className="rounded-[5px] bg-white text-[#0a1f4d] font-black hover:bg-amber-100">
              <Printer className="mr-2 h-4 w-4" /> {t("eticket.print")}
            </Button>
          </div>
        </div>

        {/* Bilhete */}
        <div className="overflow-hidden rounded-[5px] border border-amber-400/40 bg-[#0a1f4d] shadow-2xl print:shadow-none">
          {/* Cabeçalho: logo oficial integral, grande, direto sobre o
              royal — sem caixinha, sem moldura. */}
          <div className="flex flex-col sm:flex-row items-center gap-4 border-b-[6px] border-amber-400 px-5 py-5 sm:px-8"
            style={{ background: "linear-gradient(120deg, #0b1f3c 0%, #123a8f 70%, #0b1f3c 100%)" }}>
            <img src="/logo-3d-2027.png" alt="Michel's Travel" data-testid="img-logo-oficial"
              className="h-28 w-28 sm:h-32 sm:w-32 object-contain shrink-0"
              style={{ filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.45))" }} />
            <div className="text-center sm:text-left flex-1">
              <h2 className="text-3xl font-black tracking-wide text-white">Michel&apos;s Travel</h2>
              <p className="text-amber-400 text-xs tracking-[0.3em] uppercase font-black">{t("eticket.officialElectronicTicket")}</p>
              {(() => {
                const state = miaBookingState(booking);
                const label = state === "issued" ? t("eticket.issued")
                  : state === "paid_pending_issuance" ? L.paid_pending
                  : state === "attention" ? L.attention : L.awaiting;
                const cls = state === "issued"
                  ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-300"
                  : state === "attention"
                    ? "bg-red-400/15 border-red-400/40 text-red-300"
                    : "bg-amber-400/15 border-amber-400/40 text-amber-300";
                return (
                  <p className={`mt-2 inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-1 text-sm font-black ${cls}`} data-testid="badge-ticket-status">
                    <BadgeCheck className="h-4 w-4" />
                    {label}
                  </p>
                );
              })()}
            </div>
            {/* Dois códigos, separados e nomeados: MT é da agência;
                o localizador é da companhia, em destaque. */}
            <div className="grid grid-cols-1 gap-2 text-center sm:text-right">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-blue-200 font-bold">{t("eticket.agency_code")}</p>
                <p className="font-mono text-xl font-black tracking-[0.15em] text-white">{booking.referenceCode || "—"}</p>
              </div>
              <div className="rounded-[5px] border border-amber-400/50 bg-amber-400/10 px-4 py-2">
                <p className="text-[11px] uppercase tracking-widest text-amber-300 font-bold">{t("eticket.airline_locator")}</p>
                <p className="font-mono text-3xl font-black tracking-[0.2em] text-white" data-testid="text-airline-pnr">{pnr || "—"}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4 p-5 sm:p-8">
              {/* Passageiro + número real (ou nenhum número) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[5px] border border-white/10 bg-white/5 p-4">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-blue-300 font-bold">{t("eticket.passenger")}</p>
                  {passengerNames.length
                    ? passengerNames.map((n: string) => (
                        <p key={n} className="text-lg font-black text-white">{n.toUpperCase()}</p>
                      ))
                    : <p className="text-lg font-black text-white">—</p>}
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-blue-300 font-bold">{t("eticket.number")}</p>
                  {ticketNumbers.length ? (
                    ticketNumbers.map((n) => (
                      <p key={n} className="text-lg font-mono font-black text-white" data-testid="text-ticket-number">{n}</p>
                    ))
                  ) : (
                    <p className="text-base font-bold text-amber-300" data-testid="text-ticket-issued-no-number">
                      {t("eticket.issued_use_locator")}
                    </p>
                  )}
                </div>
                {booking.totalPrice && (
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-blue-300 font-bold">{["issued", "paid_pending_issuance"].includes(miaBookingState(booking)) ? t("confirm.total_paid") : L.total_booking}</p>
                    <p className="text-lg font-black text-white">
                      {booking.currency || "USD"} {Number(booking.totalPrice).toFixed(2)}
                    </p>
                  </div>
                )}
                {(checkedQty > 0 || carryQty > 0) && (
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-blue-300 font-bold">{t("eticket.baggage")}</p>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-base font-bold text-white">
                      {checkedQty > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Luggage className="h-4 w-4 text-amber-400" /> {checkedQty}× {t("eticket.checked_bag")}
                        </span>
                      )}
                      {carryQty > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Briefcase className="h-4 w-4 text-amber-400" /> {carryQty}× {t("eticket.carry_on")}
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>

              {/* Trechos */}
              {slices.map((slice: any, si: number) => (
                /* Detalhes do voo: letra menor SO nesta div no celular
                   (ordem presidente 21/dez/2026 09:08 — segundo voo
                   cortado). sm+ identico ao anterior; resto do
                   bilhete intocado (tradicao). */
                <div key={si} data-testid="card-flight-details" className="rounded-[5px] border border-white/10 bg-white/[0.04] p-3 sm:p-5">
                  <h3 className="mb-3 sm:mb-4 flex items-center gap-2 text-[11px] sm:text-xs font-black uppercase tracking-widest text-amber-300">
                    <Plane className="h-4 w-4" />
                    {slices.length > 1 ? `${t("eticket.leg")} ${si + 1}` : t("confirm.flight_details")}
                    {fmtDuration(slice.duration) && (
                      <span className="ml-auto inline-flex items-center gap-1 text-blue-200 normal-case tracking-normal">
                        <Clock className="h-3.5 w-3.5" /> {fmtDuration(slice.duration)}
                      </span>
                    )}
                  </h3>
                  {(slice.segments || []).map((seg: any, gi: number) => (
                    <div key={gi} className={gi > 0 ? "mt-5 border-t border-dashed border-white/15 pt-5" : ""}>
                      <div className="flex items-center justify-between gap-2 sm:gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[22px] leading-none sm:text-4xl font-black text-white">{seg.originCode || "—"}</p>
                          <p className="text-xs leading-snug break-words sm:text-sm font-semibold text-blue-200">{seg.originCity || ""}</p>
                          <p className="text-[11px] leading-snug break-words sm:text-xs text-slate-400">{seg.originName || ""}{seg.originTerminal ? ` · ${t("eticket.terminal")} ${seg.originTerminal}` : ""}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1 sm:gap-1.5 text-[11px] leading-snug sm:text-base font-black text-amber-300">
                            <Calendar className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> {fmtDate(seg.departureTime)} · {fmtTime(seg.departureTime)}
                          </p>
                        </div>
                        <div className="flex min-w-0 shrink flex-col items-center px-0 sm:px-2">
                          <p className="text-center text-[11px] leading-tight break-words sm:text-xs font-black text-slate-300">
                            {t("eticket.flight")} {seg.flightNumber || "—"}
                          </p>
                          <div className="flex w-10 sm:w-36 items-center">
                            <div className="h-[2px] w-full bg-amber-400/60" />
                            <Plane className="mx-1 h-4 w-4 sm:h-5 sm:w-5 shrink-0 rotate-45 text-amber-400" />
                            <div className="h-[2px] w-full bg-amber-400/60" />
                          </div>
                          {fd.cabinClass && <p className="text-center text-[11px] sm:text-xs font-bold capitalize text-slate-400">{fd.cabinClass}</p>}
                        </div>
                        <div className="min-w-0 flex-1 text-right">
                          <p className="text-[22px] leading-none sm:text-4xl font-black text-white">{seg.destinationCode || "—"}</p>
                          <p className="text-xs leading-snug break-words sm:text-sm font-semibold text-blue-200">{seg.destinationCity || ""}</p>
                          <p className="text-[11px] leading-snug break-words sm:text-xs text-slate-400">{seg.destinationName || ""}{seg.destinationTerminal ? ` · ${t("eticket.terminal")} ${seg.destinationTerminal}` : ""}</p>
                          <p className="mt-1 flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 text-[11px] leading-snug sm:text-base font-black text-amber-300">
                            <Calendar className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> {fmtDate(seg.arrivalTime)} · {fmtTime(seg.arrivalTime)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}

              {/* Políticas da tarifa, quando a companhia informa */}
              {(conditions.refundBeforeDeparture || conditions.changeBeforeDeparture) && (
                <div className="rounded-[5px] border border-white/10 bg-white/5 p-4 text-sm text-blue-100 space-y-1">
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-300">
                    <ShieldCheck className="h-4 w-4" /> {t("eticket.fare_rules")}
                  </p>
                  {conditions.refundBeforeDeparture && (
                    <p>{conditions.refundBeforeDeparture.allowed
                      ? `${t("eticket.refund_allowed")}${conditions.refundBeforeDeparture.penaltyAmount ? ` (${conditions.refundBeforeDeparture.penaltyCurrency || ""} ${conditions.refundBeforeDeparture.penaltyAmount})` : ""}`
                      : t("eticket.refund_not_allowed")}</p>
                  )}
                  {conditions.changeBeforeDeparture && (
                    <p>{conditions.changeBeforeDeparture.allowed ? t("eticket.change_allowed") : t("eticket.change_not_allowed")}</p>
                  )}
                </div>
              )}

              <div className="rounded-[5px] border border-white/10 bg-white/5 p-4 text-sm text-blue-100 space-y-2">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-300">
                  <Clock className="h-4 w-4" /> {t("eticket.before_travel")}
                </p>
                <p>{t("confirm.arrival_notice")}</p>
                <p>{t("confirm.checkin_notice")}</p>
                <p>{t("confirm.id_notice")}</p>
              </div>
            </div>

            {/* Coluna do localizador / QR real / MIA */}
            <div className="space-y-4 border-t border-dashed border-white/20 p-5 sm:p-8 lg:border-l lg:border-t-0">
              <div className="rounded-[5px] border border-amber-400/40 bg-amber-400/10 p-4 text-center">
                {manageUrlTop && qrDataUrl ? (
                  <>
                    <img src={qrDataUrl} alt={t("eticket.gateScan")} className="mx-auto h-36 w-36 rounded-[5px] bg-white p-1" data-testid="img-airline-qr" />
                    <p className="mt-2 text-xs text-blue-100">{t("eticket.qr_hint")}</p>
                  </>
                ) : (
                  <p className="text-xs text-blue-100">{t("eticket.checkin_with_locator")}</p>
                )}
                <p className="mt-3 font-mono text-2xl font-black tracking-[0.15em] text-white">{pnr || "—"}</p>
                <p className="font-mono text-base font-bold text-amber-300">{surname}</p>
                {manageUrlTop && (
                  <a href={manageUrlTop} target="_blank" rel="noreferrer" data-testid="link-manage-airline"
                    className="mt-3 inline-block rounded-[5px] border border-white/25 px-4 py-2 text-sm font-black text-white">
                    {L.manage_airline}
                  </a>
                )}
              </div>

              {/* MIA dentro do fluxo, no passo final da jornada */}
              <div className="rounded-[5px] border border-white/10 bg-white/5 p-4 print:hidden" data-testid="card-mia-eticket">
                <p className="flex items-center gap-2 text-sm font-black text-white">
                  <Sparkles className="h-4 w-4 text-amber-400" /> MIA
                </p>
                {/* MIA só confirma pagamento+emissão com status real
                    (presidente 21/dez/2026 09:09): emitido só com
                    pago/confirmado E ticketStatus issued. */}
                <p className="mt-1 text-sm text-blue-100" data-testid="text-mia-eticket-status">
                  {t(miaBookingTextKey("eticket.mia_text", miaBookingState(booking), pnr), pnr ? { locator: pnr } : undefined)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={openMia} data-testid="button-mia-eticket" className="rounded-[5px] bg-amber-400 px-4 py-2 text-sm font-black text-[#0a1f4d]">
                    {t("eticket.mia_button")}
                  </button>
                  <a href="https://wa.me/18623501161" target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-white/25 px-4 py-2 text-sm font-black text-white">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                </div>
              </div>

              <div className="space-y-2 text-sm text-blue-100">
                <p className="text-xs font-black uppercase tracking-widest text-amber-300">{t("confirm.important_info")}</p>
                <p>{t("confirm.baggage_notice")}</p>
                <p>{t("confirm.noshow_notice")}</p>
                <p>{t("confirm.change_notice")}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#07163d] px-5 py-4 text-sm font-bold text-blue-200 sm:px-8">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-amber-400" /> Michel&apos;s Travel · Newark, NJ
            </span>
            <span>contato@michelstravel.com · WhatsApp (862) 350-1161 · michelstravel.com</span>
          </div>
        </div>
      </div>
    </div>
    <ETicketPrint
      booking={booking}
      ticketNumbers={ticketNumbers}
      qrDataUrl={qrDataUrl}
      manageUrl={manageUrlTop}
      t={t}
      language={language}
    />
    </>
  );
}
