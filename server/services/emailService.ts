/**
 * E-mail transacional da Michel's Travel (Lote 3 da Jornada Única,
 * 21/dez/2026).
 *
 * Regras fail-closed:
 * - Sem SMTP configurado (SMTP_HOST/SMTP_USER/SMTP_PASS no cofre),
 *   NADA é enviado e nada finge envio: retorna false e registra a
 *   pendência em log estruturado [EMAIL-PENDENCY]. A flag
 *   confirmationEmailSent só é gravada pelos chamadores quando
 *   esta função retorna true.
 * - Remetente é sempre a agência (contato@michelstravel.com, ou
 *   SMTP_FROM definido pelo presidente no cofre) — nunca o usuário
 *   SMTP, que pode ser um e-mail pessoal (white-label).
 * - O texto só afirma "confirmado/emitido/pago" com status real:
 *   emitido exige ticketStatus "issued" ou número de bilhete
 *   verificado pelo chamador; pagamento sem emissão diz exatamente
 *   isso; pendente/cancelado nunca vira "Booking Confirmed".
 * - Número de bilhete falso da companhia de teste ("1") nunca é
 *   exibido: só número real (10+ dígitos), mesma regra da tela.
 * - Só e-mail transacional da reserva. Cadastro→disparo de
 *   marketing está SEGURADO por ordem do presidente — nada aqui
 *   dispara campanha.
 */
import nodemailer from "nodemailer";

const AGENCY_NAME = "Michel's Travel";
const AGENCY_EMAIL = "contato@michelstravel.com";
const AGENCY_PHONE = "+1 (862) 350-1161";

export type EmailLanguage = "pt" | "en" | "es";

export function normalizeEmailLanguage(value: unknown): EmailLanguage {
  const v = String(value || "").trim().toLowerCase().slice(0, 2);
  return v === "en" || v === "es" ? v : "pt";
}

const LOCALES: Record<EmailLanguage, string> = {
  pt: "pt-BR",
  en: "en-US",
  es: "es-ES",
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Número de e-ticket real tem 10+ dígitos; "1" (teste) nunca aparece. */
export function realEmailTicketNumbers(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : String(raw || "").split(",");
  return list
    .map((s) => String(s).trim())
    .filter((s) => /^\d{10,}$/.test(s.replace(/[\s-]/g, "")));
}

export function isSmtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS);
}

/** Remetente visível ao cliente: agência, nunca o login SMTP. */
export function agencyFromAddress(env: NodeJS.ProcessEnv = process.env): string {
  const from = env.SMTP_FROM?.trim();
  return from || AGENCY_EMAIL;
}

let transporterCache: { signature: string; transporter: nodemailer.Transporter } | null = null;
let smtpWarned = false;

function getTransporter(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const portRaw = parseInt(process.env.SMTP_PORT || "587", 10);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;

  if (!host || !user || !pass) {
    if (!smtpWarned) {
      smtpWarned = true;
      console.warn("[EMAIL] SMTP não configurado (SMTP_HOST/SMTP_USER/SMTP_PASS no cofre). Nenhum e-mail será enviado; pendências ficam registradas.");
    }
    return null;
  }

  const signature = `${host}:${port}:${user}`;
  if (transporterCache?.signature === signature) return transporterCache.transporter;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  transporterCache = { signature, transporter };
  return transporter;
}

export interface EmailPendency {
  kind: "booking_confirmation" | "chat_escalation" | "plain";
  referenceCode?: string;
  reason: "smtp_not_configured" | "send_failed";
  at: string;
}

function recordPendency(
  pendency: Omit<EmailPendency, "at">,
  onPendency?: (p: EmailPendency) => void | Promise<void>,
): void {
  const entry: EmailPendency = { ...pendency, at: new Date().toISOString() };
  // Log sem endereço do cliente: a fila durável de pedidos é das
  // rotas/coordenador; aqui fica o registro honesto da pendência.
  console.warn(`[EMAIL-PENDENCY] ${JSON.stringify(entry)}`);
  if (onPendency) {
    Promise.resolve()
      .then(() => onPendency(entry))
      .catch(() => {});
  }
}

function formatCurrency(amount: string | number, currency: string, language: EmailLanguage): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return `${currency} ${amount}`;
  try {
    return new Intl.NumberFormat(LOCALES[language], {
      style: "currency",
      currency: currency || "USD",
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

function formatDate(dateStr: string, language: EmailLanguage): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(LOCALES[language], {
    weekday: "short", year: "numeric", month: "short", day: "numeric",
  });
}

function formatTime(dateStr: string, language: EmailLanguage): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleTimeString(LOCALES[language], {
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

export interface BookingEmailData {
  referenceCode: string;
  contactEmail: string;
  contactPhone?: string | null;
  totalPrice: string;
  currency: string;
  status: string;
  flightData: any;
  passengerDetails: any[];
  createdAt: string | Date;
  /** Localizador da companhia (booking_reference Duffel), verificado. */
  bookingReference?: string | null;
  /** Números de e-ticket verificados nos documents da ordem. */
  ticketNumbers?: string[];
  /** Status real de emissão ("issued" só com bilhete verificado). */
  ticketStatus?: string | null;
  /** Idioma do cliente; padrão português (clientela da agência). */
  language?: string | null;
}

export type ConfirmationEmailState =
  | "issued"
  | "paid_pending_issuance"
  | "awaiting"
  | "attention";

/**
 * Estado honesto do e-mail, mesma régua da MIA na tela: emitido só
 * com ticketStatus "issued" ou número de bilhete verificado pelo
 * chamador (a presença do número prova a emissão mesmo quando ele
 * é o "1" de teste, que nunca é exibido).
 */
export function confirmationEmailState(booking: BookingEmailData): ConfirmationEmailState {
  const status = String(booking.status || "").trim().toLowerCase();
  const ticket = String(booking.ticketStatus || "").trim().toLowerCase();
  if (
    ["cancelled", "canceled", "refunded", "failed", "expired"].includes(status) ||
    ["cancelled", "canceled", "failed"].includes(ticket)
  ) {
    return "attention";
  }
  const paid = status === "confirmed" || status === "completed";
  const issued = ticket === "issued" || (booking.ticketNumbers?.length ?? 0) > 0;
  if (paid && issued) return "issued";
  if (paid) return "paid_pending_issuance";
  return "awaiting";
}

const STRINGS: Record<EmailLanguage, Record<string, string>> = {
  pt: {
    subject_issued: "Bilhete emitido",
    subject_paid_pending_issuance: "Pagamento confirmado — emissão em andamento",
    subject_awaiting: "Sua reserva está em andamento",
    subject_attention: "Sua reserva precisa de atenção",
    title_issued: "Bilhete emitido!",
    title_paid_pending_issuance: "Pagamento confirmado",
    title_awaiting: "Reserva em andamento",
    title_attention: "Reserva precisa de atenção",
    subtitle_issued: "Pagamento confirmado e bilhete emitido. Guarde este e-mail.",
    subtitle_paid_pending_issuance: "Recebemos seu pagamento. A emissão do bilhete ainda está em andamento — avisaremos assim que o bilhete for emitido.",
    subtitle_awaiting: "Ainda aguardamos a confirmação do pagamento e da emissão. Este e-mail não é a confirmação final da viagem.",
    subtitle_attention: "O status desta reserva mudou. Fale com a Michel's Travel antes de viajar.",
    agency_code: "Código da reserva (Michel's Travel)",
    save_code: "Guarde este código: é com ele que você consulta sua reserva em Minhas Viagens.",
    locator: "Localizador da companhia (PNR)",
    locator_hint: "Use o localizador e o sobrenome do passageiro no site/app da companhia para check-in e gerenciamento.",
    ticket_number: "Número do bilhete eletrônico",
    flight_details: "Detalhes do voo",
    outbound: "Voo de ida",
    return_flight: "Voo de volta",
    leg: "Trecho",
    terminal: "Terminal",
    passengers: "Passageiros",
    adult: "Adulto",
    child: "Criança",
    infant: "Bebê",
    carry_on: "Bagagem de mão",
    checked: "Bagagem despachada",
    baggage_unknown: "Bagagem: confira o que a sua tarifa inclui antes de viajar; taxas da companhia podem se aplicar.",
    fare_rules: "Regras da tarifa",
    change_allowed: "Alteração antes da partida: permitida",
    change_allowed_fee: "Alteração antes da partida: permitida com taxa de",
    change_not_allowed: "Alteração antes da partida: não permitida pela tarifa",
    refund_allowed: "Reembolso antes da partida: permitido",
    refund_allowed_fee: "Reembolso antes da partida: permitido com taxa de",
    refund_not_allowed: "Reembolso antes da partida: não permitido pela tarifa",
    total_paid: "Total pago",
    total_booking: "Total da reserva",
    important: "Informações importantes",
    checkin: "Check-in online: geralmente abre 24–48h antes da partida, no site/app da companhia.",
    arrival: "Chegue ao aeroporto 3h antes de voos internacionais e 2h antes de voos domésticos.",
    documents: "Documentos: passaporte válido para viagem internacional; confira exigências do destino.",
    noshow: "Não comparecer ao embarque (no-show) pode resultar na perda do voo e do valor, conforme a tarifa.",
    help: "Precisa de ajuda?",
    reply_hint: "Você pode responder a este e-mail ou falar com a gente no WhatsApp.",
    footer: "E-mail transacional da sua reserva na Michel's Travel, Newark, NJ, USA.",
  },
  en: {
    subject_issued: "Ticket issued",
    subject_paid_pending_issuance: "Payment confirmed — issuance in progress",
    subject_awaiting: "Your booking is in progress",
    subject_attention: "Your booking needs attention",
    title_issued: "Ticket issued!",
    title_paid_pending_issuance: "Payment confirmed",
    title_awaiting: "Booking in progress",
    title_attention: "Booking needs attention",
    subtitle_issued: "Payment confirmed and ticket issued. Please keep this email.",
    subtitle_paid_pending_issuance: "We received your payment. Ticket issuance is still in progress — we will let you know as soon as the ticket is issued.",
    subtitle_awaiting: "We are still waiting for payment and issuance confirmation. This email is not the final travel confirmation.",
    subtitle_attention: "This booking's status has changed. Please contact Michel's Travel before traveling.",
    agency_code: "Booking code (Michel's Travel)",
    save_code: "Keep this code: use it to look up your booking in My Trips.",
    locator: "Airline locator (PNR)",
    locator_hint: "Use the locator and the passenger's last name on the airline website/app for check-in and trip management.",
    ticket_number: "E-ticket number",
    flight_details: "Flight details",
    outbound: "Outbound flight",
    return_flight: "Return flight",
    leg: "Leg",
    terminal: "Terminal",
    passengers: "Passengers",
    adult: "Adult",
    child: "Child",
    infant: "Infant",
    carry_on: "Carry-on baggage",
    checked: "Checked baggage",
    baggage_unknown: "Baggage: check what your fare includes before traveling; airline fees may apply.",
    fare_rules: "Fare rules",
    change_allowed: "Changes before departure: allowed",
    change_allowed_fee: "Changes before departure: allowed with a fee of",
    change_not_allowed: "Changes before departure: not allowed by the fare",
    refund_allowed: "Refund before departure: allowed",
    refund_allowed_fee: "Refund before departure: allowed with a fee of",
    refund_not_allowed: "Refund before departure: not allowed by the fare",
    total_paid: "Total paid",
    total_booking: "Booking total",
    important: "Important information",
    checkin: "Online check-in usually opens 24–48 hours before departure on the airline website/app.",
    arrival: "Arrive at the airport 3 hours before international flights and 2 hours before domestic flights.",
    documents: "Documents: a valid passport is required for international travel; check destination requirements.",
    noshow: "Not showing up for boarding (no-show) may result in losing the flight and its value, per the fare rules.",
    help: "Need help?",
    reply_hint: "You can reply to this email or reach us on WhatsApp.",
    footer: "Transactional email about your Michel's Travel booking, Newark, NJ, USA.",
  },
  es: {
    subject_issued: "Billete emitido",
    subject_paid_pending_issuance: "Pago confirmado — emisión en curso",
    subject_awaiting: "Su reserva está en curso",
    subject_attention: "Su reserva necesita atención",
    title_issued: "¡Billete emitido!",
    title_paid_pending_issuance: "Pago confirmado",
    title_awaiting: "Reserva en curso",
    title_attention: "La reserva necesita atención",
    subtitle_issued: "Pago confirmado y billete emitido. Guarde este correo.",
    subtitle_paid_pending_issuance: "Recibimos su pago. La emisión del billete aún está en curso — le avisaremos en cuanto el billete sea emitido.",
    subtitle_awaiting: "Aún esperamos la confirmación del pago y de la emisión. Este correo no es la confirmación final del viaje.",
    subtitle_attention: "El estado de esta reserva cambió. Hable con Michel's Travel antes de viajar.",
    agency_code: "Código de reserva (Michel's Travel)",
    save_code: "Guarde este código: con él consulta su reserva en Mis Viajes.",
    locator: "Localizador de la aerolínea (PNR)",
    locator_hint: "Use el localizador y el apellido del pasajero en el sitio/app de la aerolínea para el check-in y la gestión del viaje.",
    ticket_number: "Número del billete electrónico",
    flight_details: "Detalles del vuelo",
    outbound: "Vuelo de ida",
    return_flight: "Vuelo de vuelta",
    leg: "Tramo",
    terminal: "Terminal",
    passengers: "Pasajeros",
    adult: "Adulto",
    child: "Niño",
    infant: "Bebé",
    carry_on: "Equipaje de mano",
    checked: "Equipaje facturado",
    baggage_unknown: "Equipaje: verifique lo que incluye su tarifa antes de viajar; pueden aplicarse cargos de la aerolínea.",
    fare_rules: "Reglas de la tarifa",
    change_allowed: "Cambios antes de la salida: permitidos",
    change_allowed_fee: "Cambios antes de la salida: permitidos con un cargo de",
    change_not_allowed: "Cambios antes de la salida: no permitidos por la tarifa",
    refund_allowed: "Reembolso antes de la salida: permitido",
    refund_allowed_fee: "Reembolso antes de la salida: permitido con un cargo de",
    refund_not_allowed: "Reembolso antes de la salida: no permitido por la tarifa",
    total_paid: "Total pagado",
    total_booking: "Total de la reserva",
    important: "Información importante",
    checkin: "El check-in en línea generalmente abre 24–48 h antes de la salida, en el sitio/app de la aerolínea.",
    arrival: "Llegue al aeropuerto 3 h antes de vuelos internacionales y 2 h antes de vuelos nacionales.",
    documents: "Documentos: pasaporte válido para viaje internacional; verifique los requisitos del destino.",
    noshow: "No presentarse al embarque (no-show) puede resultar en la pérdida del vuelo y de su valor, según la tarifa.",
    help: "¿Necesita ayuda?",
    reply_hint: "Puede responder a este correo o hablar con nosotros por WhatsApp.",
    footer: "Correo transaccional de su reserva en Michel's Travel, Newark, NJ, USA.",
  },
};

function baggageLines(fd: any, slice: any, s: Record<string, string>): string[] {
  const baggages: any[] =
    (Array.isArray(slice?.baggages) && slice.baggages.length > 0 ? slice.baggages : null) ||
    fd?.passengers?.[0]?.baggages ||
    [];
  return baggages
    .filter((b: any) => (b?.quantity ?? 0) > 0)
    .map((b: any) => `${b.type === "carry_on" ? s.carry_on : s.checked}: ${b.quantity}`);
}

export function buildConfirmationSubject(booking: BookingEmailData): string {
  const language = normalizeEmailLanguage(booking.language);
  const s = STRINGS[language];
  const state = confirmationEmailState(booking);
  return `${s[`subject_${state}`]} — ${booking.referenceCode} | ${AGENCY_NAME}`;
}

export function buildConfirmationHTML(booking: BookingEmailData): string {
  const language = normalizeEmailLanguage(booking.language);
  const s = STRINGS[language];
  const state = confirmationEmailState(booking);
  const fd = booking.flightData || {};
  const passengers = booking.passengerDetails || [];
  const slices = Array.isArray(fd.slices) ? fd.slices : [];
  const ticketNumbers = realEmailTicketNumbers(booking.ticketNumbers || []);
  const paid = state === "issued" || state === "paid_pending_issuance";
  const headerBg = state === "attention" ? "#7f1d1d" : state === "awaiting" ? "#92400e" : "#0a2470";

  let flightHTML = "";
  let anyBaggage = false;
  if (slices.length > 0) {
    slices.forEach((slice: any, i: number) => {
      const label = slices.length > 2
        ? `${s.leg} ${i + 1}`
        : i === 0 ? s.outbound : s.return_flight;
      const firstSegment = slice.segments?.[0];
      const departureDate = firstSegment?.departureTime
        ? formatDate(firstSegment.departureTime, language)
        : "";
      const bags = baggageLines(fd, slice, s);
      if (bags.length > 0) anyBaggage = true;

      flightHTML += `
        <div style="background:#f4f7ff;border:1px solid #d7e2fb;border-radius:5px;padding:16px;margin-bottom:12px;">
          <div style="font-weight:bold;color:#0a2470;font-size:15px;">${escapeHtml(label)}${departureDate ? ` · <span style="font-size:12px;color:#4b5b7d;font-weight:normal;">${escapeHtml(departureDate)}</span>` : ""}</div>
          ${(slice.segments || []).map((seg: any, idx: number) => `
            <div style="padding:12px 0;${idx < slice.segments.length - 1 ? "border-bottom:1px dashed #d7e2fb;" : ""}">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="text-align:left;vertical-align:top;">
                  <div style="font-size:20px;font-weight:bold;color:#111827;">${escapeHtml(seg.departureTime ? formatTime(seg.departureTime, language) : "")}</div>
                  <div style="font-size:14px;color:#374151;font-weight:600;">${escapeHtml(seg.originCode || "")}</div>
                  <div style="font-size:11px;color:#6b7280;">${escapeHtml(seg.originCity || "")}</div>
                  ${seg.originTerminal ? `<div style="font-size:10px;color:#6b7280;">${escapeHtml(s.terminal)} ${escapeHtml(seg.originTerminal)}</div>` : ""}
                </td>
                <td style="text-align:center;vertical-align:top;padding:0 12px;">
                  <div style="font-size:11px;color:#0a2470;font-weight:600;">${escapeHtml(seg.carrierName || fd.airline || "")}</div>
                  <div style="font-size:10px;color:#6b7280;">${escapeHtml(seg.flightNumber || "")}${seg.aircraftType ? ` · ${escapeHtml(seg.aircraftType)}` : ""}</div>
                  ${seg.duration ? `<div style="font-size:10px;color:#9ca3af;">${escapeHtml(seg.duration)}</div>` : ""}
                </td>
                <td style="text-align:right;vertical-align:top;">
                  <div style="font-size:20px;font-weight:bold;color:#111827;">${escapeHtml(seg.arrivalTime ? formatTime(seg.arrivalTime, language) : "")}</div>
                  <div style="font-size:14px;color:#374151;font-weight:600;">${escapeHtml(seg.destinationCode || "")}</div>
                  <div style="font-size:11px;color:#6b7280;">${escapeHtml(seg.destinationCity || "")}</div>
                  ${seg.destinationTerminal ? `<div style="font-size:10px;color:#6b7280;">${escapeHtml(s.terminal)} ${escapeHtml(seg.destinationTerminal)}</div>` : ""}
                </td>
              </tr></table>
            </div>
          `).join("")}
          ${bags.length > 0 ? `<div style="font-size:12px;color:#374151;margin-top:8px;">${bags.map(escapeHtml).join(" &bull; ")}</div>` : ""}
        </div>`;
    });
  } else if (fd.origin || fd.destination) {
    flightHTML = `
      <div style="background:#f4f7ff;border:1px solid #d7e2fb;border-radius:5px;padding:16px;margin-bottom:12px;">
        <div style="font-size:14px;"><strong>${escapeHtml(fd.airline || "")}</strong> ${escapeHtml(fd.flightNumber || "")}</div>
        <div style="font-size:14px;margin-top:4px;">${escapeHtml(fd.origin || "")} &rarr; ${escapeHtml(fd.destination || "")}</div>
        ${fd.departureTime ? `<div style="font-size:12px;color:#6b7280;margin-top:2px;">${escapeHtml(formatDate(fd.departureTime, language))} · ${escapeHtml(formatTime(fd.departureTime, language))}</div>` : ""}
      </div>`;
  }

  const passengerHTML = passengers.map((p: any) => `
    <div style="padding:8px 12px;background:#f4f7ff;border-radius:5px;margin-bottom:6px;">
      <div style="font-weight:600;font-size:14px;color:#111827;">${escapeHtml(`${p.givenName || ""} ${p.familyName || ""}`.trim())}</div>
      <div style="font-size:12px;color:#6b7280;">${escapeHtml(p.type === "child" ? s.child : p.type === "infant_without_seat" ? s.infant : s.adult)}</div>
    </div>`).join("");

  const conditions = fd.conditions || {};
  const fareLine = (rule: any, allowed: string, allowedFee: string, notAllowed: string) =>
    rule
      ? `<div>${escapeHtml(rule.allowed
          ? rule.penaltyAmount
            ? `${allowedFee} ${formatCurrency(rule.penaltyAmount, rule.penaltyCurrency || booking.currency || "USD", language)}`
            : allowed
          : notAllowed)}</div>`
      : "";
  const fareHTML = conditions.changeBeforeDeparture || conditions.refundBeforeDeparture
    ? `<h3 style="font-size:14px;color:#0a2470;margin:16px 0 8px;">${escapeHtml(s.fare_rules)}</h3>
       <div style="font-size:13px;color:#374151;line-height:1.8;">
         ${fareLine(conditions.changeBeforeDeparture, s.change_allowed, s.change_allowed_fee, s.change_not_allowed)}
         ${fareLine(conditions.refundBeforeDeparture, s.refund_allowed, s.refund_allowed_fee, s.refund_not_allowed)}
       </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="${LOCALES[language]}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#eef2fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:20px;">
    <div style="background:white;border-radius:5px;overflow:hidden;box-shadow:0 2px 8px rgba(10,36,112,0.15);">
      <div style="background:${headerBg};padding:28px 24px;text-align:center;">
        <div style="color:#fbbf24;font-size:12px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;">${escapeHtml(AGENCY_NAME)}</div>
        <h1 style="color:white;font-size:22px;margin:10px 0 0;">${escapeHtml(s[`title_${state}`])}</h1>
        <p style="color:rgba(255,255,255,0.88);font-size:14px;margin:8px 0 0;">${escapeHtml(s[`subtitle_${state}`])}</p>
      </div>
      <div style="padding:24px;">
        <div style="background:#eef2fb;border:1px solid #d7e2fb;border-radius:5px;padding:16px;text-align:center;margin-bottom:16px;">
          <div style="font-size:12px;color:#0a2470;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(s.agency_code)}</div>
          <div style="font-size:28px;font-weight:bold;color:#0a2470;font-family:monospace;margin-top:4px;">${escapeHtml(booking.referenceCode)}</div>
          <div style="font-size:11px;color:#6b7280;margin-top:6px;">${escapeHtml(s.save_code)}</div>
        </div>
        ${booking.bookingReference ? `
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:5px;padding:16px;text-align:center;margin-bottom:16px;">
          <div style="font-size:12px;color:#92400e;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(s.locator)}</div>
          <div style="font-size:28px;font-weight:bold;color:#111827;font-family:monospace;margin-top:4px;">${escapeHtml(booking.bookingReference)}</div>
          <div style="font-size:11px;color:#6b7280;margin-top:6px;">${escapeHtml(s.locator_hint)}</div>
        </div>` : ""}
        ${ticketNumbers.length > 0 ? `
        <div style="background:#eef2fb;border:1px solid #d7e2fb;border-radius:5px;padding:16px;text-align:center;margin-bottom:16px;">
          <div style="font-size:12px;color:#0a2470;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(s.ticket_number)}</div>
          ${ticketNumbers.map((n) => `<div style="font-size:20px;font-weight:bold;color:#0a2470;font-family:monospace;margin-top:4px;">${escapeHtml(n)}</div>`).join("")}
        </div>` : ""}
        ${flightHTML ? `<h3 style="font-size:14px;color:#0a2470;margin:0 0 8px;">${escapeHtml(s.flight_details)}</h3>${flightHTML}` : ""}
        ${!anyBaggage ? `<p style="font-size:12px;color:#6b7280;">${escapeHtml(s.baggage_unknown)}</p>` : ""}
        ${passengers.length > 0 ? `<h3 style="font-size:14px;color:#0a2470;margin:16px 0 8px;">${escapeHtml(s.passengers)} (${passengers.length})</h3>${passengerHTML}` : ""}
        ${fareHTML}
        <div style="background:#eef2fb;border-radius:5px;padding:16px;text-align:center;margin-top:16px;">
          <div style="font-size:12px;color:#0a2470;font-weight:bold;">${escapeHtml(paid ? s.total_paid : s.total_booking)}</div>
          <div style="font-size:24px;font-weight:bold;color:#0a2470;">${escapeHtml(formatCurrency(booking.totalPrice, booking.currency || "USD", language))}</div>
        </div>
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:5px;padding:16px;margin-top:16px;">
          <h4 style="font-size:14px;color:#92400e;margin:0 0 8px;">${escapeHtml(s.important)}</h4>
          <ul style="margin:0;padding:0 0 0 16px;font-size:12px;color:#78350f;line-height:1.8;">
            <li>${escapeHtml(s.checkin)}</li>
            <li>${escapeHtml(s.arrival)}</li>
            <li>${escapeHtml(s.documents)}</li>
            <li>${escapeHtml(s.noshow)}</li>
          </ul>
        </div>
        <div style="text-align:center;margin-top:20px;">
          <h4 style="font-size:13px;color:#0a2470;margin:0 0 8px;">${escapeHtml(s.help)}</h4>
          <div style="font-size:13px;color:#374151;">
            <strong>${escapeHtml(AGENCY_NAME)}</strong><br />
            <a href="mailto:${AGENCY_EMAIL}" style="color:#0a2470;">${AGENCY_EMAIL}</a> &bull;
            <a href="tel:+18623501161" style="color:#0a2470;">WhatsApp ${AGENCY_PHONE}</a><br />
            <span style="font-size:11px;color:#6b7280;">${escapeHtml(s.reply_hint)}</span>
          </div>
        </div>
      </div>
      <div style="background:#f4f7ff;padding:16px;text-align:center;font-size:11px;color:#6b7280;">
        &copy; ${new Date().getFullYear()} ${escapeHtml(AGENCY_NAME)}. ${escapeHtml(s.footer)}
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function buildConfirmationText(booking: BookingEmailData): string {
  const language = normalizeEmailLanguage(booking.language);
  const s = STRINGS[language];
  const state = confirmationEmailState(booking);
  const fd = booking.flightData || {};
  const slices = Array.isArray(fd.slices) ? fd.slices : [];
  const ticketNumbers = realEmailTicketNumbers(booking.ticketNumbers || []);
  const paid = state === "issued" || state === "paid_pending_issuance";
  const lines: string[] = [
    `${AGENCY_NAME} — ${s[`title_${state}`]}`,
    s[`subtitle_${state}`],
    "",
    `${s.agency_code}: ${booking.referenceCode}`,
  ];
  if (booking.bookingReference) lines.push(`${s.locator}: ${booking.bookingReference}`);
  for (const n of ticketNumbers) lines.push(`${s.ticket_number}: ${n}`);
  slices.forEach((slice: any, i: number) => {
    lines.push("", slices.length > 2 ? `${s.leg} ${i + 1}` : i === 0 ? s.outbound : s.return_flight);
    for (const seg of slice.segments || []) {
      lines.push(
        `${seg.originCode || ""} ${seg.departureTime ? `${formatDate(seg.departureTime, language)} ${formatTime(seg.departureTime, language)}` : ""} -> ` +
        `${seg.destinationCode || ""} ${seg.arrivalTime ? `${formatDate(seg.arrivalTime, language)} ${formatTime(seg.arrivalTime, language)}` : ""}` +
        `${seg.flightNumber ? ` · ${seg.flightNumber}` : ""}`,
      );
    }
    for (const bag of baggageLines(fd, slice, s)) lines.push(bag);
  });
  const passengers = (booking.passengerDetails || [])
    .map((p: any) => `${p.givenName || ""} ${p.familyName || ""}`.trim())
    .filter(Boolean);
  if (passengers.length > 0) lines.push("", `${s.passengers}: ${passengers.join(", ")}`);
  lines.push(
    "",
    `${paid ? s.total_paid : s.total_booking}: ${formatCurrency(booking.totalPrice, booking.currency || "USD", language)}`,
    "",
    s.checkin,
    s.arrival,
    s.documents,
    s.noshow,
    "",
    `${s.help} ${AGENCY_NAME} · ${AGENCY_EMAIL} · WhatsApp ${AGENCY_PHONE}`,
  );
  return lines.join("\n");
}

export interface SendEmailOptions {
  onPendency?: (p: EmailPendency) => void | Promise<void>;
}

/**
 * Envia a confirmação transacional. Retorna true SOMENTE se o SMTP
 * aceitou a mensagem; sem SMTP ou com falha, registra a pendência
 * e retorna false (fail-closed — quem chama não marca como enviado).
 */
export async function sendBookingConfirmationEmail(
  booking: BookingEmailData,
  opts: SendEmailOptions = {},
): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter) {
    recordPendency(
      { kind: "booking_confirmation", referenceCode: booking.referenceCode, reason: "smtp_not_configured" },
      opts.onPendency,
    );
    return false;
  }
  try {
    await transporter.sendMail({
      from: `"${AGENCY_NAME}" <${agencyFromAddress()}>`,
      replyTo: AGENCY_EMAIL,
      to: booking.contactEmail,
      subject: buildConfirmationSubject(booking),
      html: buildConfirmationHTML(booking),
      text: buildConfirmationText(booking),
    });
    console.log(`[EMAIL] Confirmação enviada (Ref: ${booking.referenceCode})`);
    return true;
  } catch (error) {
    console.error("[EMAIL] Falha ao enviar confirmação:", error);
    recordPendency(
      { kind: "booking_confirmation", referenceCode: booking.referenceCode, reason: "send_failed" },
      opts.onPendency,
    );
    return false;
  }
}

/**
 * Confirmação na transição p/ issued (gate 18/dez/2026): emissão
 * tardia via webhook Duffel ou /sync também dispara o e-mail —
 * antes só o webhook Stripe e a tela de sucesso disparavam, e
 * quem fechava a aba ficava sem documento. Só com e-ticket
 * verificado e uma vez; onSent grava a flag só se SMTP aceitou.
 */
export async function maybeSendIssuedConfirmation(
  booking: any,
  onSent: () => Promise<void>,
  opts: SendEmailOptions = {},
): Promise<boolean> {
  if (!booking || booking.confirmationEmailSent) return false;
  if (booking.ticketStatus !== "issued" || !booking.ticketNumber) return false;
  const sent = await sendBookingConfirmationEmail(
    {
      referenceCode: booking.referenceCode || `MT-${booking.id}`,
      contactEmail: booking.contactEmail,
      contactPhone: booking.contactPhone,
      totalPrice: booking.totalPrice,
      currency: booking.currency || "USD",
      status: booking.status || "confirmed",
      flightData: booking.flightData,
      passengerDetails: booking.passengerDetails || [],
      createdAt: booking.createdAt?.toString() || new Date().toISOString(),
      bookingReference: booking.providerBookingReference ?? booking.duffelBookingReference,
      ticketNumbers: String(booking.ticketNumber).split(",").map((t: string) => t.trim()).filter(Boolean),
      ticketStatus: booking.ticketStatus,
      language: booking.language ?? booking.flightData?.language ?? null,
    },
    opts,
  );
  if (sent) await onSent().catch(() => {});
  return sent;
}

export async function sendChatEscalationEmail(
  sessionId: string,
  chatLog: string,
  opts: SendEmailOptions = {},
): Promise<boolean> {
  const transporter = getTransporter();
  const safeSessionId = escapeHtml(sessionId);
  const subject = `[URGENTE] Cliente solicitou atendimento humano - Chat #${String(sessionId).replace(/[\r\n]/g, " ")}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: #dc2626; color: white; padding: 16px 24px; border-radius: 5px 5px 0 0;">
        <h2 style="margin: 0;">Cliente Precisa de Atendimento</h2>
      </div>
      <div style="padding: 24px; background: #f9fafb; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 5px 5px;">
        <p>Um cliente no chatbot solicitou falar com um atendente humano.</p>
        <p><strong>Chat ID:</strong> #${safeSessionId}</p>
        <p><strong>Data:</strong> ${new Date().toLocaleString("pt-BR", { timeZone: "America/New_York" })}</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
        <h3>Histórico da Conversa:</h3>
        <pre style="background: white; padding: 16px; border-radius: 5px; border: 1px solid #e5e7eb; white-space: pre-wrap; font-size: 13px; line-height: 1.5;">${escapeHtml(chatLog.replace(/\[ESCALATE\]/g, ""))}</pre>
        <p style="margin-top: 16px; color: #6b7280; font-size: 13px;">
          Acesse o painel admin da Michel's Travel para ver e resolver esta solicitação.
        </p>
        <p style="margin-top: 8px; color: #6b7280; font-size: 13px;">
          O cliente foi direcionado para usar a seção de Mensagens internas no site.
        </p>
      </div>
    </div>
  `;

  if (!transporter) {
    recordPendency({ kind: "chat_escalation", reason: "smtp_not_configured" }, opts.onPendency);
    return false;
  }

  try {
    await transporter.sendMail({
      from: `"${AGENCY_NAME}" <${agencyFromAddress()}>`,
      replyTo: AGENCY_EMAIL,
      to: AGENCY_EMAIL,
      subject,
      html,
    });
    console.log(`[EMAIL] Escalation notification sent for Chat #${sessionId}`);
    return true;
  } catch (error) {
    console.error("[EMAIL] Failed to send escalation:", error);
    recordPendency({ kind: "chat_escalation", reason: "send_failed" }, opts.onPendency);
    return false;
  }
}

/** E-mail simples em texto (confirmações sem preço, avisos internos). */
export async function sendPlainEmail(
  opts: { to: string; subject: string; text: string },
  sendOpts: SendEmailOptions = {},
): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter) {
    recordPendency({ kind: "plain", reason: "smtp_not_configured" }, sendOpts.onPendency);
    return false;
  }
  try {
    await transporter.sendMail({
      from: `"${AGENCY_NAME}" <${agencyFromAddress()}>`,
      replyTo: AGENCY_EMAIL,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
    });
    console.log(`[EMAIL] Sent plain email — ${opts.subject}`);
    return true;
  } catch (error) {
    console.error("[EMAIL] Failed to send plain email:", error);
    recordPendency({ kind: "plain", reason: "send_failed" }, sendOpts.onPendency);
    return false;
  }
}
