// Recibo completo Michel's Travel (ordem presidente 19/dez/2026): página da
// agência, white-label, sem cara de processador/fornecedor e sem e-mail
// pessoal. Lote 3 (21/dez/2026): status/total honestos (só "pago" com
// pagamento confirmado), PNR, trechos, bagagem e regras da tarifa;
// sem e-mail na URL, pede o e-mail em vez de fingir "não encontrado".
// Textos provisórios aguardam revisão do Marcos (comunicação).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useSearch } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { miaBookingState } from "@/lib/mia-booking-status";

const RECEIPT_L = {
  pt: {
    locator: "Localizador da companhia (PNR)", ticket: "Número do bilhete eletrônico",
    baggage: "Bagagem", checked: "despachada(s)", carry: "de mão",
    total_booking: "Total da reserva", item: "Passagem aérea (tarifa + taxas)",
    status_issued: "Bilhete emitido", status_confirmed: "Confirmada",
    status_paid_pending: "Pagamento confirmado — emissão pendente",
    status_pending: "Pendente", status_cancelled: "Cancelada",
    status_refunded: "Reembolsada", status_completed: "Concluída",
    payment_card: "Cartão de crédito (dados protegidos)",
    payment_pending: "Pagamento ainda não confirmado",
    refund_ok: "Reembolso antes da partida: permitido", refund_no: "Reembolso antes da partida: não permitido pela tarifa",
    change_ok: "Alteração antes da partida: permitida", change_no: "Alteração antes da partida: não permitida pela tarifa",
    fee: "com taxa de", leg: "Trecho", outbound: "Ida", return_flight: "Volta",
    need_email_title: "Confirme sua reserva",
    need_email_desc: "Para sua segurança, informe o e-mail usado na compra para ver o recibo.",
    email_placeholder: "E-mail da compra", view_receipt: "Ver meu recibo",
  },
  en: {
    locator: "Airline locator (PNR)", ticket: "E-ticket number",
    baggage: "Baggage", checked: "checked", carry: "carry-on",
    total_booking: "Booking total", item: "Airfare (fare + taxes)",
    status_issued: "Ticket issued", status_confirmed: "Confirmed",
    status_paid_pending: "Payment confirmed — issuance pending",
    status_pending: "Pending", status_cancelled: "Cancelled",
    status_refunded: "Refunded", status_completed: "Completed",
    payment_card: "Credit card (protected data)",
    payment_pending: "Payment not yet confirmed",
    refund_ok: "Refund before departure: allowed", refund_no: "Refund before departure: not allowed by the fare",
    change_ok: "Changes before departure: allowed", change_no: "Changes before departure: not allowed by the fare",
    fee: "with a fee of", leg: "Leg", outbound: "Outbound", return_flight: "Return",
    need_email_title: "Confirm your booking",
    need_email_desc: "For your security, enter the email used for the purchase to view the receipt.",
    email_placeholder: "Purchase email", view_receipt: "View my receipt",
  },
  es: {
    locator: "Localizador de la aerolínea (PNR)", ticket: "Número del billete electrónico",
    baggage: "Equipaje", checked: "facturada(s)", carry: "de mano",
    total_booking: "Total de la reserva", item: "Pasaje aéreo (tarifa + impuestos)",
    status_issued: "Billete emitido", status_confirmed: "Confirmada",
    status_paid_pending: "Pago confirmado — emisión pendiente",
    status_pending: "Pendiente", status_cancelled: "Cancelada",
    status_refunded: "Reembolsada", status_completed: "Completada",
    payment_card: "Tarjeta de crédito (datos protegidos)",
    payment_pending: "Pago aún no confirmado",
    refund_ok: "Reembolso antes de la salida: permitido", refund_no: "Reembolso antes de la salida: no permitido por la tarifa",
    change_ok: "Cambios antes de la salida: permitidos", change_no: "Cambios antes de la salida: no permitidos por la tarifa",
    fee: "con un cargo de", leg: "Tramo", outbound: "Ida", return_flight: "Vuelta",
    need_email_title: "Confirme su reserva",
    need_email_desc: "Por su seguridad, informe el correo usado en la compra para ver el recibo.",
    email_placeholder: "Correo de la compra", view_receipt: "Ver mi recibo",
  },
} as const;

/* Número real de e-ticket: 10+ dígitos (o "1" de teste nunca aparece). */
function realTicketNumbers(raw: unknown): string[] {
  return String(raw || "").split(",").map((x) => x.trim())
    .filter((x) => /^\d{10,}$/.test(x.replace(/[\s-]/g, "")));
}

export default function Receipt() {
  const { reference } = useParams<{ reference: string }>();
  const email = new URLSearchParams(useSearch()).get("email");
  const { t, language } = useI18n();
  const L = RECEIPT_L[language] || RECEIPT_L.pt;
  const [emailInput, setEmailInput] = useState("");
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";

  const { data: booking, isLoading, isError } = useQuery<any>({
    queryKey: ["/api/bookings/lookup", reference, email],
    queryFn: async () => {
      const res = await fetch(
        `/api/bookings/lookup?reference=${encodeURIComponent(reference || "")}&email=${encodeURIComponent(email || "")}`,
      );
      if (!res.ok) throw new Error("not found");
      return res.json();
    },
    enabled: !!reference && !!email,
  });

  if (!email) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md rounded-[5px] bg-[#0a1f4d] border-white/20">
          <CardContent className="p-8 text-center space-y-4">
            <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-20 w-20 object-contain mx-auto" />
            <p className="font-bold text-white">{L.need_email_title}</p>
            <p className="text-sm text-blue-200">{L.need_email_desc}</p>
            <input value={emailInput} onChange={(e) => setEmailInput(e.target.value)} type="email"
              placeholder={L.email_placeholder} data-testid="input-receipt-email"
              className="w-full rounded-[5px] px-3 py-3 text-gray-900" />
            <Button className="w-full rounded-[5px] bg-amber-400 text-[#0a1f4d] font-black" data-testid="button-receipt-email"
              onClick={() => {
                const em = emailInput.trim();
                if (!em || !reference) return;
                window.location.href = `/recibo/${encodeURIComponent(reference)}?email=${encodeURIComponent(em)}`;
              }}>
              {L.view_receipt}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="mt-journey min-h-screen flex items-center justify-center">…</div>;
  if (isError || !booking) return (
    <div className="mt-journey min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-md rounded-[5px]"><CardContent className="p-8 text-center">
        <p className="font-bold">{t("receipt.not_found") || "Recibo não encontrado. Confira o código e o e-mail da reserva."}</p>
      </CardContent></Card>
    </div>
  );

  const fd = booking.flightData || {};
  const slices = Array.isArray(fd.slices) ? fd.slices : [];
  const passengers = (Array.isArray(booking.passengerDetails) ? booking.passengerDetails : [])
    .map((p: any) => `${p.givenName || ""} ${p.familyName || ""}`.trim()).filter(Boolean);
  const total = Number(booking.totalPrice || 0);
  const money = (v: number, currency = booking.currency || "USD") =>
    v.toLocaleString(locale, { style: "currency", currency });
  const state = miaBookingState(booking);
  const paid = state === "issued" || state === "paid_pending_issuance";
  const statusLabel = state === "issued" ? L.status_issued
    : state === "paid_pending_issuance" ? L.status_paid_pending
    : booking.status === "completed" ? L.status_completed
    : booking.status === "cancelled" || booking.status === "canceled" ? L.status_cancelled
    : booking.status === "refunded" ? L.status_refunded
    : booking.status === "confirmed" ? L.status_confirmed : L.status_pending;
  const pnr = (booking as any).bookingReference || booking.duffelBookingReference || null;
  const ticketNumbers = realTicketNumbers(booking.ticketNumber);
  const baggages: any[] = fd.passengers?.[0]?.baggages || slices[0]?.baggages || [];
  const checkedQty = baggages.filter((b) => b.type === "checked").reduce((n, b) => n + (b.quantity || 0), 0);
  const carryQty = baggages.filter((b) => b.type === "carry_on").reduce((n, b) => n + (b.quantity || 0), 0);
  const conditions = fd.conditions || {};
  const fareLine = (rule: any, ok: string, no: string) => !rule ? null
    : rule.allowed
      ? `${ok}${rule.penaltyAmount ? ` (${L.fee} ${money(Number(rule.penaltyAmount), rule.penaltyCurrency || booking.currency || "USD")})` : ""}`
      : no;
  const fmtDateTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString(locale, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

  const rows: Array<[string, string]> = [
    [t("receipt.code") || "Código da reserva", booking.referenceCode || reference || "—"],
    ...(pnr ? [[L.locator, pnr] as [string, string]] : []),
    ...(ticketNumbers.length > 0 ? [[L.ticket, ticketNumbers.join(", ")] as [string, string]] : []),
    [t("receipt.passenger") || "Passageiro(s)", passengers.join(", ") || "—"],
    ...(slices.length > 0
      ? slices.map((slice: any, i: number) => {
          const first = slice.segments?.[0];
          const last = slice.segments?.[slice.segments.length - 1];
          const label = slices.length > 2 ? `${L.leg} ${i + 1}` : i === 0 ? L.outbound : L.return_flight;
          const flights = (slice.segments || []).map((seg: any) => seg.flightNumber).filter(Boolean).join(" · ");
          return [
            `${t("receipt.flight") || "Voo"} — ${label}`,
            `${flights ? `${flights} · ` : ""}${first?.originCode || slice.originCode || ""} → ${last?.destinationCode || slice.destinationCode || ""} · ${fmtDateTime(first?.departureTime)}`,
          ] as [string, string];
        })
      : [[t("receipt.flight") || "Voo", `${fd.flightNumber || "—"} · ${fd.origin || ""} → ${fd.destination || ""}`] as [string, string]]),
    ...((checkedQty > 0 || carryQty > 0)
      ? [[L.baggage, [checkedQty > 0 ? `${checkedQty}× ${L.checked}` : null, carryQty > 0 ? `${carryQty}× ${L.carry}` : null].filter(Boolean).join(" · ")] as [string, string]]
      : []),
    [t("receipt.date") || "Data da compra", booking.createdAt ? new Date(booking.createdAt).toLocaleString(locale) : "—"],
    [t("receipt.payment") || "Forma de pagamento", paid ? (t("receipt.card_masked") || L.payment_card) : L.payment_pending],
    [t("receipt.status") || "Status", statusLabel],
  ];

  return (
    <div className="mt-journey min-h-screen w-full py-6 px-3 sm:px-6">
      <style>{`@media print { body{background:white!important} .no-print{display:none!important} }`}</style>
      <Card className="w-full max-w-4xl mx-auto rounded-[5px] shadow-xl">
        <CardContent className="p-6 sm:p-10 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-24 w-24 object-contain" />
            <h1 className="text-2xl font-bold">{t("receipt.title") || "Recibo de compra"}</h1>
            <p className="text-sm text-gray-500">Michel&apos;s Travel · contato@michelstravel.com · WhatsApp (862) 350-1161</p>
          </div>
          <div className="divide-y">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm sm:text-base">
                <span className="text-gray-500">{k}</span><span className="font-semibold text-right">{v}</span>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3 text-sm sm:text-base">
              <span className="text-gray-500">{t("receipt.item") || L.item}</span>
              <span className="font-semibold">{money(total)}</span>
            </div>
            <div className="flex justify-between gap-4 py-4 text-lg">
              <span className="font-bold">{paid ? (t("receipt.total") || "Total pago") : L.total_booking}</span>
              <span className="font-bold">{money(total)}</span>
            </div>
          </div>
          {(conditions.refundBeforeDeparture || conditions.changeBeforeDeparture) && (
            <div className="text-sm text-gray-600 space-y-1">
              {fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no) && (
                <p>{fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no)}</p>
              )}
              {fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no) && (
                <p>{fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no)}</p>
              )}
            </div>
          )}
          <p className="text-xs text-gray-500">{t("receipt.policies") || "Alteração, cancelamento e reembolso seguem as regras da tarifa adquirida. Não comparecer ao embarque (no-show) pode resultar na perda do voo. Guarde este recibo e o código da reserva."}</p>
          <Button onClick={() => window.print()} className="no-print w-full h-14 gap-2 rounded-[5px] bg-emerald-600 text-white text-lg font-bold">
            <Printer className="h-5 w-5" />{t("receipt.print") || "Imprimir / salvar em PDF"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
