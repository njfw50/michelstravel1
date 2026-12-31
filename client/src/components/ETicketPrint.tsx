import React from "react";
import { displayAirlineName } from "@/lib/utils";

/* Documento de impressão/PDF próprio Michel's Travel (ordem do
   presidente 21/dez/2026 02:13 EST): o bilhete impresso NÃO é cópia
   do formato gráfico da tela. Formato de papel, complexo, página
   toda aproveitada com tudo que se pode informar ao cliente —
   logo oficial integral, código MT + localizador da companhia em
   destaque, passageiro, voo completo com terminais/horários/classe,
   conexões, bagagem, tarifa itemizada, políticas, recomendações,
   check-in, QR real My Trips e contato. Só dado real da reserva:
   sem número inventado, sem item que não fecha na soma. */

type T = (key: string) => string;

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : null;
}

export default function ETicketPrint({
  booking,
  ticketNumbers,
  qrDataUrl,
  manageUrl,
  t,
  language,
}: {
  booking: any;
  ticketNumbers: string[];
  qrDataUrl: string | null;
  manageUrl: string | null;
  t: T;
  language: string;
}) {
  const dateLocale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  const fd = booking.flightData || {};
  const slices: any[] = Array.isArray(fd.slices) ? fd.slices : [];
  const pnr = (booking as any).bookingReference || booking.duffelBookingReference || null;
  const isIssued = booking.ticketStatus === "issued";
  const passengers: any[] = Array.isArray(booking.passengerDetails) ? booking.passengerDetails : [];
  const passengerNames = passengers
    .map((p) => `${p.givenName || ""} ${p.familyName || ""}`.trim())
    .filter(Boolean);
  const surname = (passengers[0]?.familyName || "").toUpperCase();
  const currency = booking.currency || fd.currency || "USD";
  const money = (v: number) =>
    v.toLocaleString(dateLocale, { style: "currency", currency });

  const fmtDate = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(dateLocale, {
          weekday: "short", day: "2-digit", month: "short", year: "numeric",
        })
      : "—";
  const fmtTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" }) : "—";
  const fmtDuration = (iso?: string | null) => {
    const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso || "");
    return m ? `${m[1] || 0}h${String(m[2] || 0).padStart(2, "0")}` : null;
  };
  const layover = (fromIso?: string, toIso?: string) => {
    if (!fromIso || !toIso) return null;
    const mins = Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000);
    if (!Number.isFinite(mins) || mins <= 0) return null;
    return `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}`;
  };

  /* Bagagem: quantidade real da tarifa; array presente com zero é
     "não incluída"; sem dado, manda confirmar — nunca inventa. */
  const baggages: any[] = fd.passengers?.[0]?.baggages || slices[0]?.baggages || [];
  const hasBagData = Array.isArray(baggages) && baggages.length > 0;
  const checkedQty = baggages.filter((b) => b.type === "checked").reduce((n, b) => n + (b.quantity || 0), 0);
  const carryQty = baggages.filter((b) => b.type === "carry_on").reduce((n, b) => n + (b.quantity || 0), 0);
  const cabinName =
    fd.passengers?.[0]?.cabinClassName || fd.cabinClass || null;
  const fareBrand = fd.passengers?.[0]?.fareBrandName || null;

  /* Tarifa itemizada que fecha na soma: base + taxas da companhia,
     bagagem extra escolhida e a diferença real até o total pago
     (serviço da agência). Sem base/taxas, uma linha só. */
  const total = num(booking.totalPrice);
  const base = num(fd.baseAmount);
  const tax = num(fd.taxAmount);
  const extras: any[] = Array.isArray(fd.baggageSelections) ? fd.baggageSelections : [];
  const extrasTotal = extras.reduce((s, b) => s + (num(b?.price) || 0), 0);
  const priceRows: Array<[string, number]> = [];
  if (total !== null) {
    if (base !== null && tax !== null && base + tax <= total + 0.005) {
      priceRows.push([t("eticket.print_fare_base"), base]);
      priceRows.push([t("eticket.print_taxes"), tax]);
      if (extrasTotal > 0) priceRows.push([t("eticket.print_baggage_extra"), extrasTotal]);
      const service = Math.round((total - base - tax - extrasTotal) * 100) / 100;
      if (service > 0.005) priceRows.push([t("eticket.print_agency_service"), service]);
    } else {
      if (extrasTotal > 0 && extrasTotal < total) {
        priceRows.push([t("eticket.print_fare_taxes"), Math.round((total - extrasTotal) * 100) / 100]);
        priceRows.push([t("eticket.print_baggage_extra"), extrasTotal]);
      } else {
        priceRows.push([t("eticket.print_fare_taxes"), total]);
      }
    }
  }

  const conditions = fd.conditions || {};
  const firstSeg = slices[0]?.segments?.[0];
  const lastSlice = slices[slices.length - 1];
  const lastSeg = lastSlice?.segments?.[lastSlice.segments.length - 1];

  return (
    <article className="eticket-print" data-testid="eticket-print-doc">
      {/* Cabeçalho do documento: logo oficial integral sobre royal */}
      <header className="etp-head">
        <img src="/logo-3d-2027.png" alt="Michel's Travel" className="etp-logo" />
        <div className="etp-head-main">
          <p className="etp-brand">Michel&apos;s Travel</p>
          <p className="etp-doc-title">{t("eticket.print_doc_title")}</p>
          <p className="etp-head-sub">
            Newark, NJ · contato@michelstravel.com · WhatsApp (862) 350-1161 · michelstravel.com
          </p>
        </div>
        <div className="etp-head-status">
          <span className="etp-status">{isIssued ? t("eticket.issued") : t("confirm.confirmed")}</span>
          {booking.createdAt && (
            <span className="etp-booked">
              {t("confirm.booking_date")} {fmtDate(booking.createdAt)}
            </span>
          )}
          {firstSeg && lastSeg && (
            <span className="etp-route">
              {firstSeg.originCode} → {lastSeg.destinationCode}
            </span>
          )}
        </div>
      </header>

      {/* Códigos em destaque: MT da agência, localizador da companhia */}
      <section className="etp-codes">
        <div className="etp-code">
          <span>{t("eticket.agency_code")}</span>
          <strong>{booking.referenceCode || "—"}</strong>
        </div>
        <div className="etp-code etp-code--pnr">
          <span>{t("eticket.airline_locator")}</span>
          <strong>{pnr || "—"}</strong>
        </div>
        <div className="etp-code">
          <span>{t("eticket.number")}</span>
          <strong className="etp-code-small">
            {ticketNumbers.length ? ticketNumbers.join(" · ") : t("eticket.issued_use_locator")}
          </strong>
        </div>
      </section>

      {/* Passageiro + check-in lado a lado */}
      <section className="etp-grid etp-grid--pax">
        <div className="etp-panel">
          <h3>{t("eticket.passenger")}</h3>
          {passengerNames.length ? (
            passengerNames.map((n, i) => (
              <p key={n} className="etp-pax">
                <strong>{n.toUpperCase()}</strong>
                {passengers[i]?.type && <span> · {t(`confirm.${passengers[i].type}`) !== `confirm.${passengers[i].type}` ? t(`confirm.${passengers[i].type}`) : passengers[i].type}</span>}
              </p>
            ))
          ) : (
            <p className="etp-pax"><strong>—</strong></p>
          )}
          <dl className="etp-dl">
            {cabinName && (<><dt>{t("confirm.cabin")}</dt><dd>{cabinName}</dd></>)}
            {fareBrand && (<><dt>{t("eticket.print_fare")}</dt><dd>{fareBrand}</dd></>)}
            {fd.airline && (<><dt>{t("eticket.print_airline")}</dt><dd>{displayAirlineName(fd.airline)}</dd></>)}
          </dl>
        </div>
        <div className="etp-panel etp-checkin">
          <div className="etp-checkin-text">
            <h3>{t("eticket.print_checkin")}</h3>
            <p>{t("eticket.checkin_with_locator")}</p>
            <p className="etp-checkin-codes">
              <strong>{pnr || "—"}</strong>
              {surname && <span> · {surname}</span>}
            </p>
            {manageUrl && <p className="etp-url">{manageUrl}</p>}
            <p className="etp-note">{t("confirm.checkin_notice")} {t("confirm.arrival_notice")}</p>
          </div>
          {manageUrl && qrDataUrl && (
            <figure className="etp-qr">
              <img src={qrDataUrl} alt={t("eticket.gateScan")} />
              <figcaption>{t("eticket.qr_hint")}</figcaption>
            </figure>
          )}
        </div>
      </section>

      {/* Itinerário completo, trecho a trecho, com conexões */}
      <section className="etp-panel etp-itinerary">
        <h3>
          {t("eticket.print_itinerary")}
          <span className="etp-local-note">{t("eticket.print_local_times")}</span>
        </h3>
        {slices.map((slice: any, si: number) => (
          <div key={si} className="etp-slice">
            <p className="etp-slice-head">
              <strong>
                {slices.length > 1 ? `${t("eticket.leg")} ${si + 1} · ` : ""}
                {slice.originCode || slice.segments?.[0]?.originCode} →{" "}
                {slice.destinationCode || slice.segments?.[slice.segments.length - 1]?.destinationCode}
              </strong>
              {fmtDuration(slice.duration) && (
                <span>{t("eticket.print_total_duration")}: {fmtDuration(slice.duration)}</span>
              )}
              <span>
                {(slice.segments || []).length <= 1
                  ? t("eticket.print_nonstop")
                  : `${(slice.segments || []).length - 1} ${t("eticket.print_stops")}`}
              </span>
            </p>
            <table className="etp-table">
              <thead>
                <tr>
                  <th>{t("eticket.flight")}</th>
                  <th>{t("eticket.print_departure")}</th>
                  <th>{t("eticket.print_arrival")}</th>
                  <th>{t("eticket.print_duration")}</th>
                </tr>
              </thead>
              <tbody>
                {(slice.segments || []).map((seg: any, gi: number) => (
                  <React.Fragment key={gi}>
                    {gi > 0 && layover(slice.segments[gi - 1].arrivalTime, seg.departureTime) && (
                      <tr className="etp-layover">
                        <td colSpan={4}>
                          {t("eticket.print_layover")} {seg.originCity || seg.originCode} ·{" "}
                          {layover(slice.segments[gi - 1].arrivalTime, seg.departureTime)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="etp-flight">
                        <strong>{seg.flightNumber || "—"}</strong>
                        {seg.carrierName && <span>{seg.carrierName}</span>}
                        {seg.aircraftType && <span>{seg.aircraftType}</span>}
                        {cabinName && <span>{cabinName}</span>}
                      </td>
                      <td>
                        <strong className="etp-iata">{seg.originCode || "—"}</strong>{" "}
                        {seg.originCity || ""}
                        <span className="etp-airport">
                          {seg.originName || ""}
                          {seg.originTerminal ? ` · ${t("eticket.terminal")} ${seg.originTerminal}` : ""}
                        </span>
                        <span className="etp-when">{fmtDate(seg.departureTime)} · {fmtTime(seg.departureTime)}</span>
                      </td>
                      <td>
                        <strong className="etp-iata">{seg.destinationCode || "—"}</strong>{" "}
                        {seg.destinationCity || ""}
                        <span className="etp-airport">
                          {seg.destinationName || ""}
                          {seg.destinationTerminal ? ` · ${t("eticket.terminal")} ${seg.destinationTerminal}` : ""}
                        </span>
                        <span className="etp-when">{fmtDate(seg.arrivalTime)} · {fmtTime(seg.arrivalTime)}</span>
                      </td>
                      <td className="etp-dur">{fmtDuration(seg.duration) || "—"}</td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* Bagagem + tarifa itemizada + regras, três colunas densas */}
      <section className="etp-grid etp-grid--3">
        <div className="etp-panel">
          <h3>{t("eticket.baggage")}</h3>
          {hasBagData ? (
            <dl className="etp-dl">
              <dt>{t("eticket.checked_bag")}</dt>
              <dd>{checkedQty > 0 ? `${checkedQty}×` : t("eticket.print_not_included")}</dd>
              <dt>{t("eticket.carry_on")}</dt>
              <dd>{carryQty > 0 ? `${carryQty}×` : t("eticket.print_not_included")}</dd>
            </dl>
          ) : (
            <p>{t("eticket.print_baggage_confirm")}</p>
          )}
          <p className="etp-note">{t("confirm.baggage_notice")} {t("eticket.print_personal_item")}</p>
        </div>
        <div className="etp-panel">
          <h3>{t("confirm.price_summary")}</h3>
          {total !== null ? (
            <table className="etp-price">
              <tbody>
                {priceRows.map(([label, v]) => (
                  <tr key={label}><td>{label}</td><td>{money(v)}</td></tr>
                ))}
                <tr className="etp-total">
                  <td>{t("confirm.total_paid")}</td><td>{money(total)}</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p>—</p>
          )}
          <dl className="etp-dl">
            <dt>{t("confirm.status_label")}</dt>
            <dd>{isIssued ? t("eticket.issued") : t("confirm.confirmed")}</dd>
            {booking.createdAt && (<><dt>{t("confirm.booking_date")}</dt><dd>{fmtDate(booking.createdAt)}</dd></>)}
          </dl>
        </div>
        <div className="etp-panel">
          <h3>{t("eticket.fare_rules")}</h3>
          {conditions.refundBeforeDeparture || conditions.changeBeforeDeparture ? (
            <ul className="etp-list">
              {conditions.refundBeforeDeparture && (
                <li>
                  {conditions.refundBeforeDeparture.allowed
                    ? `${t("eticket.refund_allowed")}${conditions.refundBeforeDeparture.penaltyAmount ? ` (${conditions.refundBeforeDeparture.penaltyCurrency || currency} ${conditions.refundBeforeDeparture.penaltyAmount})` : ""}`
                    : t("eticket.refund_not_allowed")}
                </li>
              )}
              {conditions.changeBeforeDeparture && (
                <li>
                  {conditions.changeBeforeDeparture.allowed
                    ? `${t("eticket.change_allowed")}${conditions.changeBeforeDeparture.penaltyAmount ? ` (${conditions.changeBeforeDeparture.penaltyCurrency || currency} ${conditions.changeBeforeDeparture.penaltyAmount})` : ""}`
                    : t("eticket.change_not_allowed")}
                </li>
              )}
            </ul>
          ) : (
            <p>{t("eticket.print_rules_confirm")}</p>
          )}
          <p className="etp-note">{t("confirm.change_notice")}</p>
        </div>
      </section>

      {/* Recomendações + informações importantes, página toda */}
      <section className="etp-grid etp-grid--2">
        <div className="etp-panel">
          <h3>{t("eticket.before_travel")}</h3>
          <ul className="etp-list">
            <li>{t("confirm.arrival_notice")}</li>
            <li>{t("confirm.checkin_notice")}</li>
            <li>{t("confirm.id_notice")}</li>
            <li>{t("eticket.print_name_doc")}</li>
            <li>{t("eticket.print_gate")}</li>
            <li>{t("eticket.print_boarding")}</li>
          </ul>
        </div>
        <div className="etp-panel">
          <h3>{t("confirm.important_info")}</h3>
          <ul className="etp-list">
            <li>{t("confirm.noshow_notice")}</li>
            <li>{t("eticket.print_keep_doc")}</li>
            <li>{t("eticket.print_help")}</li>
            <li>{t("eticket.print_disruption")}</li>
            <li>{t("eticket.print_seat_extra")}</li>
            <li>{t("eticket.print_entry_req")}</li>
          </ul>
        </div>
      </section>

      <footer className="etp-foot">
        <span>Michel&apos;s Travel · Newark, NJ</span>
        <span>contato@michelstravel.com · WhatsApp (862) 350-1161 · michelstravel.com</span>
        <span>
          {booking.referenceCode || ""}{pnr ? ` · ${pnr}` : ""}
        </span>
      </footer>
    </article>
  );
}
