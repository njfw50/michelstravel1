import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { JourneyHeader } from "@/components/JourneyHeader";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import { format, parseISO } from "date-fns";
import {
  Plane,
  Clock,
  MapPin,
  Calendar,
  Search,
  Luggage,
  ArrowRight,
  FileText,
  User,
  Mail,
  Phone,
  Building2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Printer,
  AlertCircle,
  CheckCircle,
  XCircle,
  HelpCircle,
  Receipt,
  Ticket,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import type { Booking, BookingLog } from "@shared/schema";
import { SEO } from "@/components/SEO";
import { SeatMapDialog } from "@/components/SeatMapDialog";
import { CheckInDialog } from "@/components/CheckInDialog";
import { openLoginDialog } from "@/lib/auth-utils";
import {
  AGENCY_EMAIL,
  AGENCY_WHATSAPP_DISPLAY,
  buildWhatsAppHref,
  buildWhatsAppMessage,
} from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

function formatDuration(duration: string) {
  if (!duration) return "";
  const h = duration.match(/(\d+)H/);
  const m = duration.match(/(\d+)M/);
  return `${h ? h[1] : "0"}h ${m ? m[1] : "0"}m`;
}

function safeDateFormat(dateStr: string, fmt: string) {
  try {
    return format(parseISO(dateStr), fmt);
  } catch {
    return dateStr;
  }
}

/* Lote 3 (21/dez/2026): Minhas Reservas honesta PT/EN/ES — status
   real (cancelada não é "cancelada com sucesso"), PNR só quando a
   companhia emitiu localizador, código MT nunca rotulado de PNR. */
const TRIPS_L = {
  pt: {
    confirmed: "Confirmada", pending: "Pendente", test: "Teste", cancelled: "Cancelada",
    refunded: "Reembolsada", completed: "Concluída", failed: "Falhou", expired: "Expirada",
    issued: "Bilhete emitido", issuance_pending: "Emissão pendente",
    agency_code: "Código da reserva (Michel's Travel)", locator: "Localizador da companhia (PNR)",
    checkin: "Fazer check-in", seats_bags: "Assentos e malas", eticket: "Bilhete / PDF",
    outbound: "Voo de ida", return_flight: "Voo de volta", leg: "Trecho",
    cancel_no: "Não", cancel_direct: "Cancelamento online indisponível para esta reserva — ela continua ativa. Fale com a Michel's Travel.", cancel_fail: "Não foi possível cancelar agora. Fale com a Michel's Travel.",
    mode_standard: "Modo padrão", mode_senior: "Modo sênior", email: "E-mail",
    senior_trip_to: "Sua viagem para", senior_departure: "Saída", senior_arrival: "Chegada",
    senior_outbound: "Seu voo de ida", senior_return: "Seu voo de volta", senior_leg: "Trecho",
    senior_we_checkin: "Nós fazemos o seu check-in", senior_print: "Imprimir / salvar em PDF",
    senior_help: "Preciso de ajuda rápida", senior_topic: "Assessoria Sênior de Viagem",
    senior_reference: "Referência",
    load_error_title: "Não consegui carregar suas reservas",
    load_error_desc: "Isso não quer dizer que você não tenha reservas. Tente de novo ou consulte pelo código MT e e-mail acima.",
    retry: "Tentar de novo",
  },
  en: {
    confirmed: "Confirmed", pending: "Pending", test: "Test", cancelled: "Cancelled",
    refunded: "Refunded", completed: "Completed", failed: "Failed", expired: "Expired",
    issued: "Ticket issued", issuance_pending: "Issuance pending",
    agency_code: "Booking code (Michel's Travel)", locator: "Airline locator (PNR)",
    checkin: "Check in", seats_bags: "Seats & bags", eticket: "Ticket / PDF",
    outbound: "Outbound flight", return_flight: "Return flight", leg: "Leg",
    cancel_no: "No", cancel_direct: "Online cancellation is not available for this booking — it remains active. Please contact Michel's Travel.", cancel_fail: "We could not cancel right now. Please contact Michel's Travel.",
    mode_standard: "Standard mode", mode_senior: "Senior mode", email: "Email",
    senior_trip_to: "Your trip to", senior_departure: "Departure", senior_arrival: "Arrival",
    senior_outbound: "Your outbound flight", senior_return: "Your return flight", senior_leg: "Leg",
    senior_we_checkin: "We will check you in", senior_print: "Print / save as PDF",
    senior_help: "I need quick help", senior_topic: "Senior Travel Assistance",
    senior_reference: "Reference",
    load_error_title: "We could not load your bookings",
    load_error_desc: "That does not mean you have no bookings. Try again or look up by MT code and email above.",
    retry: "Try again",
  },
  es: {
    confirmed: "Confirmada", pending: "Pendiente", test: "Prueba", cancelled: "Cancelada",
    refunded: "Reembolsada", completed: "Completada", failed: "Falló", expired: "Expirada",
    issued: "Billete emitido", issuance_pending: "Emisión pendiente",
    agency_code: "Código de reserva (Michel's Travel)", locator: "Localizador de la aerolínea (PNR)",
    checkin: "Hacer check-in", seats_bags: "Asientos y equipaje", eticket: "Billete / PDF",
    outbound: "Vuelo de ida", return_flight: "Vuelo de vuelta", leg: "Tramo",
    cancel_no: "No", cancel_direct: "Cancelación en línea no disponible para esta reserva — sigue activa. Hable con Michel's Travel.", cancel_fail: "No pudimos cancelar ahora. Hable con Michel's Travel.",
    mode_standard: "Modo estándar", mode_senior: "Modo sénior", email: "Correo",
    senior_trip_to: "Su viaje a", senior_departure: "Salida", senior_arrival: "Llegada",
    senior_outbound: "Su vuelo de ida", senior_return: "Su vuelo de vuelta", senior_leg: "Tramo",
    senior_we_checkin: "Nosotros hacemos su check-in", senior_print: "Imprimir / guardar en PDF",
    senior_help: "Necesito ayuda rápida", senior_topic: "Asesoría Sénior de Viaje",
    senior_reference: "Referencia",
    load_error_title: "No pudimos cargar sus reservas",
    load_error_desc: "Eso no significa que no tenga reservas. Inténtelo de nuevo o consulte por código MT y correo arriba.",
    retry: "Intentar de nuevo",
  },
} as const;

function StatusBadge({ status, ticketStatus }: { status: string; ticketStatus?: string | null }) {
  const { language } = useI18n();
  const L = TRIPS_L[language] || TRIPS_L.pt;
  const config: Record<string, { label: string; className: string }> = {
    confirmed: { label: L.confirmed, className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    pending: { label: L.pending, className: "bg-amber-50 text-amber-700 border-amber-200" },
    test: { label: L.test, className: "bg-blue-50 text-blue-700 border-blue-200" },
    cancelled: { label: L.cancelled, className: "bg-red-50 text-red-700 border-red-200" },
    canceled: { label: L.cancelled, className: "bg-red-50 text-red-700 border-red-200" },
    refunded: { label: L.refunded, className: "bg-red-50 text-red-700 border-red-200" },
    completed: { label: L.completed, className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    failed: { label: L.failed, className: "bg-red-50 text-red-700 border-red-200" },
    expired: { label: L.expired, className: "bg-gray-50 text-gray-700 border-gray-200" },
  };
  const c = config[status] || config.pending;
  const issued = ticketStatus === "issued";
  const showIssuance = ["confirmed", "completed"].includes(status);
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <Badge className={c.className}>{c.label}</Badge>
      {showIssuance && (
        <Badge className={issued
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-amber-50 text-amber-700 border-amber-200"}>
          {issued ? L.issued : L.issuance_pending}
        </Badge>
      )}
    </span>
  );
}

function StandardTripCard({ booking, defaultExpanded = false }: { booking: Booking; defaultExpanded?: boolean }) {
  const { t, language } = useI18n();
  const L = TRIPS_L[language] || TRIPS_L.pt;
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);
  const [, setLocation] = useLocation();
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [cancelResult, setCancelResult] = useState<{ success: boolean; message?: string; refundAmount?: string } | null>(null);
  const [showSeatMap, setShowSeatMap] = useState(false);
  const [showCheckIn, setShowCheckIn] = useState(false);

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/bookings/${booking.id}/cancel`, {
        referenceCode: booking.referenceCode,
        contactEmail: booking.contactEmail,
      });
      return await res.json();
    },
    onSuccess: (data: { success: boolean; message?: string; refundAmount?: string }) => {
      setCancelResult(data);
      setCancelConfirm(false);
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: ["/api/bookings"] });
      }
    },
    onError: () => {
      setCancelResult({ success: false, message: L.cancel_fail });
      setCancelConfirm(false);
    },
  });

  const fd = booking.flightData as any;
  const passengers = booking.passengerDetails as any[];
  const slices = fd?.slices || [];
  const canCancel = ["confirmed","pending"].includes(booking.status || "");

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <Card className="bg-white border-gray-200 shadow-sm rounded-[5px] overflow-hidden">
        <button type="button" onClick={() => setExpanded(!expanded)} className="w-full text-left p-5 flex items-center justify-between gap-4 hover:bg-gray-50 transition-colors">
          <div className="flex items-center gap-4 flex-1 min-w-0 flex-wrap">
            <div className="h-11 w-11 rounded-[5px] bg-blue-50 flex items-center justify-center border border-blue-100 shrink-0">
              <Plane className="h-5 w-5 text-blue-500" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-gray-900 text-sm">
                  {fd?.origin || "---"} <ArrowRight className="inline h-3 w-3 text-gray-400" /> {fd?.destination || "---"}
                </span>
                <StatusBadge status={booking.status || "pending"} ticketStatus={(booking as any).ticketStatus} />
              </div>
              <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{fd?.departureTime ? safeDateFormat(fd.departureTime, "dd MMM yyyy") : "---"}</span>
                <span className="flex items-center gap-1"><FileText className="h-3 w-3" />{booking.referenceCode || "---"}</span>
              </div>
            </div>
          </div>
          {expanded ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
        </button>

        {expanded && (
          <div className="border-t border-gray-200 p-5 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 uppercase font-bold tracking-wider">{(booking as any).bookingReference ? L.locator : L.agency_code}</span>
                <span className="font-mono font-bold text-blue-600 text-lg">{(booking as any).bookingReference || booking.referenceCode}</span>
                {(booking as any).bookingReference && booking.referenceCode && (
                  <span className="text-xs text-gray-500">{L.agency_code}: <span className="font-mono font-bold">{booking.referenceCode}</span></span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button size="sm" variant="outline" className="gap-2 border-gray-200 text-gray-600" onClick={() => setShowCheckIn(true)}>
                  <CheckCircle className="h-3.5 w-3.5" /> {L.checkin}
                </Button>
                <Button size="sm" variant="outline" className="gap-2 border-gray-200 text-gray-600" onClick={() => setShowSeatMap(true)}>
                  <Luggage className="h-3.5 w-3.5" /> {L.seats_bags}
                </Button>
                <Button size="sm" variant="outline" className="border-amber-200 text-amber-700 bg-amber-50" onClick={(e) => {
                  e.stopPropagation();
                  const url = `/eticket/${booking.referenceCode}?email=${encodeURIComponent(booking.contactEmail)}`;
                  window.open(url, "_blank");
                }}>
                  <Receipt className="h-3.5 w-3.5" /> {L.eticket}
                </Button>
              </div>
            </div>

            <Separator className="bg-gray-100" />
            
            {/* Itinerário Rápido */}
            <div className="space-y-4">
              {slices.map((slice: any, si: number) => (
                <div key={si} className="text-sm">
                  <div className="font-bold text-gray-900 mb-1">{slices.length > 2 ? `${L.leg} ${si + 1}` : si === 0 ? L.outbound : L.return_flight}</div>
                  {slice.segments?.map((seg: any, sgi: number) => (
                    <div key={sgi} className="flex justify-between items-center text-gray-600 border-l-2 border-blue-200 pl-3 ml-2 mb-2">
                      <div>
                        <b>{seg.originCode}</b> {safeDateFormat(seg.departureTime, "HH:mm")} <ArrowRight className="inline h-3 w-3 mx-1" />
                        <b>{seg.destinationCode}</b> {safeDateFormat(seg.arrivalTime, "HH:mm")}
                      </div>
                      <span className="text-xs">{seg.carrierName} {seg.flightNumber}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <Separator className="bg-gray-100" />
            
            {cancelResult && (
              <div className={`p-3 rounded-[5px] border text-sm ${cancelResult.success ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"}`}>
                <div className="flex items-center gap-2">
                  {cancelResult.success ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  <span className="font-medium">{cancelResult.success ? `${t("trips.cancelled_success") || "Reserva cancelada com sucesso"}${cancelResult.refundAmount ? ` · US$ ${cancelResult.refundAmount}` : ""}` : cancelResult.message}</span>
                </div>
              </div>
            )}

            {cancelPreview && (
              <div className="p-3 rounded-[5px] border border-amber-200 bg-amber-50 text-sm text-amber-900">
                {cancelPreview.previewAvailable
                  ? <>Você recebe de volta <strong>{cancelPreview.currency} {cancelPreview.refundAmount ?? "a confirmar"}</strong>{cancelPreview.penaltyAmount != null && <> · multa {cancelPreview.currency} {cancelPreview.penaltyAmount}</>}{cancelPreview.deadline && <> · prazo até {cancelPreview.deadline}</>}</>
                  : cancelPreview.message}
              </div>
            )}
            {canCancel && (booking as any).checkoutMode === "direct" && !cancelResult?.success && (<p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-[5px] p-3">{L.cancel_direct}</p>)}
            {canCancel && (booking as any).checkoutMode !== "direct" && !cancelResult?.success && (
              <div className="flex justify-end">
                {cancelConfirm ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setCancelConfirm(false)}>{L.cancel_no}</Button>
                    <Button size="sm" className="bg-red-600 text-white" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending || previewLoading || ((booking as any).checkoutMode === "direct" && !cancelPreview?.previewAvailable)}>{t("trips.cancel_booking") || "Cancelar Viagem"}</Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" disabled={previewLoading} onClick={async () => { setPreviewLoading(true); try { const r = await apiRequest("POST", `/api/bookings/${booking.id}/cancel-preview`, { referenceCode: booking.referenceCode, contactEmail: booking.contactEmail }); setCancelPreview(await r.json()); } catch { setCancelPreview({ previewAvailable: false, message: L.cancel_fail }); } finally { setPreviewLoading(false); setCancelConfirm(true); } }} className="text-red-600 border-red-200 hover:bg-red-50">{t("trips.cancel_booking") || "Cancelar Viagem"}</Button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
      
      <SeatMapDialog
        open={showSeatMap}
        onOpenChange={setShowSeatMap}
        bookingId={booking.id.toString()}
        referenceCode={booking.referenceCode || ''}
        contactEmail={booking.contactEmail}
      />
      
      <CheckInDialog
        open={showCheckIn}
        onOpenChange={setShowCheckIn}
        booking={booking}
      />
    </motion.div>
  );
}

function SeniorTripCard({ booking, defaultExpanded = false }: { booking: Booking; defaultExpanded?: boolean }) {
  const { t, language } = useI18n();
  const L = TRIPS_L[language] || TRIPS_L.pt;
  const [expanded, setExpanded] = useState(defaultExpanded);
  
  const fd = booking.flightData as any;
  const slices = fd?.slices || [];
  const whatsAppHref = buildWhatsAppHref(buildWhatsAppMessage({ language: (language || "pt") as ContactLanguage, topic: L.senior_topic, details: [`${L.senior_reference}: ${booking.referenceCode}`] }));

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <Card className="bg-white border-blue-200 shadow-md rounded-[5px] overflow-hidden border-2">
        <button type="button" onClick={() => setExpanded(!expanded)} className="w-full text-left p-6 flex items-center justify-between gap-4 hover:bg-blue-50 transition-colors">
          <div className="flex items-center gap-5 flex-1 flex-wrap">
            <div className="h-14 w-14 rounded-[5px] bg-blue-100 flex items-center justify-center border border-blue-200 shrink-0">
              <Plane className="h-7 w-7 text-blue-600" />
            </div>
            <div>
              <div className="font-bold text-gray-900 text-xl mb-1">
                {L.senior_trip_to} {fd?.destination || "---"}
              </div>
              <div className="text-base text-gray-600 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-blue-500" />
                {fd?.departureTime ? safeDateFormat(fd.departureTime, "dd de MMMM de yyyy") : "---"}
              </div>
            </div>
          </div>
          {expanded ? <ChevronUp className="h-8 w-8 text-blue-500" /> : <ChevronDown className="h-8 w-8 text-blue-500" />}
        </button>

        {expanded && (
          <div className="border-t-2 border-blue-100 p-6 space-y-6">
            <div className="bg-blue-50 p-4 rounded-[5px] border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <span className="block text-sm text-blue-700 font-bold mb-1">{(booking as any).bookingReference ? L.locator : L.agency_code}:</span>
                <span className="font-mono font-black text-blue-900 text-2xl tracking-widest">{(booking as any).bookingReference || booking.referenceCode}</span>
                {(booking as any).bookingReference && booking.referenceCode && (
                  <span className="block text-sm text-blue-700 mt-1">{L.agency_code}: <span className="font-mono font-bold">{booking.referenceCode}</span></span>
                )}
                <span className="block mt-2"><StatusBadge status={booking.status || "pending"} ticketStatus={(booking as any).ticketStatus} /></span>
              </div>
              <a href={whatsAppHref} target="_blank" rel="noreferrer" className="w-full sm:w-auto text-center inline-flex items-center justify-center px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-[5px] text-lg transition-colors shadow-lg shadow-emerald-200">
                <Phone className="mr-2 h-5 w-5" /> {L.senior_we_checkin}
              </a>
            </div>

            <div className="space-y-6">
              {slices.map((slice: any, si: number) => {
                const firstSeg = slice.segments?.[0];
                const lastSeg = slice.segments?.[slice.segments.length - 1];
                return (
                  <div key={si} className="bg-gray-50 rounded-[5px] p-5 border border-gray-200">
                    <h3 className="font-black text-lg text-gray-900 mb-4">{slices.length > 2 ? `${L.senior_leg} ${si + 1}` : si === 0 ? L.senior_outbound : L.senior_return}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <div className="text-sm text-gray-500 mb-1">{L.senior_departure}:</div>
                        <div className="font-black text-2xl text-gray-900">{safeDateFormat(firstSeg?.departureTime, "HH:mm")}</div>
                        <div className="text-base font-bold text-gray-700">{firstSeg?.originCode}</div>
                      </div>
                      <div>
                        <div className="text-sm text-gray-500 mb-1">{L.senior_arrival}:</div>
                        <div className="font-black text-2xl text-gray-900">{safeDateFormat(lastSeg?.arrivalTime, "HH:mm")}</div>
                        <div className="text-base font-bold text-gray-700">{lastSeg?.destinationCode}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Button size="lg" className="w-full text-base font-bold h-14 bg-blue-100 text-blue-800 hover:bg-blue-200" onClick={() => { window.location.href = `/eticket/${booking.referenceCode}?email=${encodeURIComponent(booking.contactEmail)}`; }}>
                <Printer className="mr-2 h-5 w-5" /> {L.senior_print}
              </Button>
              <a href={whatsAppHref} target="_blank" rel="noreferrer" className="w-full inline-flex items-center justify-center h-14 px-4 bg-gray-900 hover:bg-gray-800 text-white font-bold rounded-[5px] text-base transition-colors">
                <HelpCircle className="mr-2 h-5 w-5" /> {L.senior_help}
              </a>
            </div>
          </div>
        )}
      </Card>
    </motion.div>
  );
}

function BookingLookupSection({
  reference,
  onReferenceChange,
}: {
  reference: string;
  onReferenceChange: (value: string) => void;
}) {
  const { t, language } = useI18n();
  const [email, setEmail] = useState("");
  const [searchTriggered, setSearchTriggered] = useState(false);
  const [, setLocation] = useLocation();

  const { data: foundBooking, isLoading, isError } = useQuery<Booking>({
    queryKey: ["/api/bookings/lookup", reference, email],
    queryFn: async () => {
      const res = await fetch(`/api/bookings/lookup?reference=${encodeURIComponent(reference.trim())}&email=${encodeURIComponent(email.trim())}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Not found");
      }
      return res.json();
    },
    enabled: searchTriggered && !!reference.trim() && !!email.trim(),
    retry: false,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (reference.trim() && email.trim()) {
      setSearchTriggered(true);
    }
  };

  /* Rodada 9: WhatsApp com o contexto da consulta — código, rota e
     data da reserva encontrada. Antes o link abria um chat vazio e a
     equipe precisava interrogar o cliente do zero. */
  const foundFlight = (foundBooking?.flightData as any) || null;
  const lookupWhatsAppHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      language: (language || "pt") as ContactLanguage,
      topic:
        language === "en"
          ? "Help with my booking"
          : language === "es"
            ? "Ayuda con mi reserva"
            : "Ajuda com a minha reserva",
      details: [
        reference ? `${language === "en" ? "Booking code" : language === "es" ? "Código de reserva" : "Código de reserva"}: ${reference}` : null,
        foundFlight?.origin && foundFlight?.destination
          ? `${language === "en" ? "Flight" : language === "es" ? "Vuelo" : "Voo"}: ${foundFlight.origin} → ${foundFlight.destination}`
          : null,
        foundFlight?.departureTime
          ? `${language === "en" ? "Departure" : language === "es" ? "Salida" : "Ida"}: ${safeDateFormat(foundFlight.departureTime, "dd/MM/yyyy")}`
          : null,
      ],
    }),
  );

  return (
    <Card id="booking-lookup" className="bg-white border-gray-200 shadow-sm rounded-[5px] scroll-mt-[120px]" data-testid="card-booking-lookup">
      <CardContent className="p-5">
        <h3 className="font-bold text-gray-900 text-sm mb-1 flex items-center gap-2">
          <Search className="h-4 w-4 text-blue-500" />
          {t("trips.lookup_title") || "Look Up a Booking"}
        </h3>
        <p className="text-xs text-gray-500 mb-4">{t("trips.lookup_desc") || "Enter your reference code and email to find your booking"}</p>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
          <Input
            placeholder={t("trips.lookup_ref_placeholder") || "Reference (e.g. MT-ABC123)"}
            value={reference}
            onChange={(e) => { onReferenceChange(e.target.value.toUpperCase()); setSearchTriggered(false); }}
            className="bg-white border-gray-200 text-gray-900 placeholder:text-gray-400"
            data-testid="input-lookup-reference"
          />
          <Input
            type="email"
            placeholder={t("trips.lookup_email_placeholder") || "Email used for booking"}
            value={email}
            onChange={(e) => { setEmail(e.target.value); setSearchTriggered(false); }}
            className="bg-white border-gray-200 text-gray-900 placeholder:text-gray-400"
            data-testid="input-lookup-email"
          />
          <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold shrink-0" data-testid="button-lookup-search">
            <Search className="h-4 w-4 mr-2" />
            {t("trips.lookup_button") || "Search"}
          </Button>
        </form>

        {searchTriggered && isLoading && (
          <div className="mt-4 text-center text-sm text-gray-500">{t("trips.lookup_searching") || "Searching..."}</div>
        )}

        {searchTriggered && isError && (
          <div className="mt-4 p-4 rounded-[5px] bg-red-50 border border-red-100 flex items-center gap-3" data-testid="text-lookup-error">
            <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-red-700">{t("trips.lookup_not_found") || "Booking not found"}</p>
              <p className="text-xs text-red-500">{t("trips.lookup_not_found_desc") || "Please check your reference code and email address."}</p>
            </div>
          </div>
        )}

        {searchTriggered && foundBooking && (
          <div className="mt-4">
            <StandardTripCard booking={foundBooking} defaultExpanded />
            <a
              href={lookupWhatsAppHref}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-[5px] bg-emerald-500 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-600"
              data-testid="link-lookup-whatsapp"
            >
              <Phone className="h-4 w-4" />
              {language === "en"
                ? "Chat about this booking on WhatsApp"
                : language === "es"
                  ? "Hablar sobre esta reserva por WhatsApp"
                  : "Falar sobre esta reserva no WhatsApp"}
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function MyTrips() {
  const { user, isLoading: authLoading } = useAuth();
  const { t, language } = useI18n();
  const L = TRIPS_L[language] || TRIPS_L.pt;
  const [, setLocation] = useLocation();
  /* Rodada 9: o código digitado na consulta sobe p/ cá, para o
     WhatsApp da página já abrir com o contexto da consulta. */
  const [lookupReference, setLookupReference] = useState("");
  const whatsAppHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      language: (language || "pt") as ContactLanguage,
      topic:
        language === "en"
          ? "Help with my trips"
          : language === "es"
            ? "Ayuda con mis viajes"
            : "Ajuda com minhas viagens",
      details: [
        language === "en" ? "Page: My Trips" : language === "es" ? "Página: Mis Viajes" : "Página: Minhas Viagens",
        lookupReference
          ? `${language === "en" ? "Booking code" : language === "es" ? "Código de reserva" : "Código de reserva"}: ${lookupReference}`
          : null,
      ],
    }),
  );

  const { data: bookings, isLoading: bookingsLoading, isError: bookingsError, refetch: refetchBookings } = useQuery<Booking[]>({
    queryKey: ["/api/bookings"],
    queryFn: async () => {
      const res = await fetch("/api/bookings", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!user,
  });

  const [simulationMode, setSimulationMode] = useState<"standard" | "senior">("standard");

  return (
    <div className={`mt-journey min-h-screen pb-20 ${simulationMode === "senior" ? "mt-journey--senior" : ""}`}>
      <SEO title="Minhas Viagens" description="Acompanhe suas reservas de voo e gerencie suas viagens." path="/my-trips" noindex={true} />
      <div className="border-b border-white/10 pt-8 pb-6 px-4">
        <div className="container mx-auto max-w-4xl flex justify-between items-center flex-wrap gap-4">
          {/* Rodada 9: sem initial={{ opacity: 0 }} aqui — na produção
              o conteúdo acima da dobra ficava invisível no primeiro
              carregamento (só aparecia após interação). O cabeçalho
              fixo do Layout já tem o recuo certo no <main> (88/104px);
              o que faltava era o conteúdo não depender de uma animação
              de montagem para existir na primeira pintura. */}
          <div>
            <h1 className="text-3xl font-bold font-display text-gray-900" data-testid="text-my-trips-title">
              {t("trips.title") || "My Trips"}
            </h1>
            <p className="text-gray-500 mt-1">
              {t("trips.subtitle") || "View your booking history, check flight details, and manage your trips"}
            </p>
          </div>
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setSimulationMode("standard")}
              className={`px-4 py-2 text-sm font-bold rounded-md transition-colors ${simulationMode === "standard" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
            >
              {L.mode_standard}
            </button>
            <button
              onClick={() => setSimulationMode("senior")}
              className={`px-4 py-2 text-sm font-bold rounded-md transition-colors ${simulationMode === "senior" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500"}`}
            >
              {L.mode_senior}
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto max-w-4xl px-4 mt-8 space-y-6">
        {/* Vigia 21/dez: anônimo não está no Passo 7/7 — progresso só
            para quem tem reserva/conta; visitante vê a consulta sem tracker. */}
        <JourneyHeader step={user ? 7 : undefined} senior={simulationMode === "senior"} miaKey="journey.mia_trips" />
        {authLoading && (
          <Card className="bg-white border-gray-200 shadow-sm rounded-[5px]" data-testid="card-auth-loading">
            <CardContent className="p-10 flex justify-center">
              <div className="animate-pulse h-6 w-48 bg-gray-200 rounded-[5px]" />
            </CardContent>
          </Card>
        )}

        {!authLoading && !user && (
          <div>
            <BookingLookupSection reference={lookupReference} onReferenceChange={setLookupReference} />

            <Card className="bg-white border-gray-200 shadow-sm rounded-[5px] mt-6" data-testid="card-login-prompt">
              <CardContent className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="h-16 w-16 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                  <User className="h-7 w-7 text-blue-500" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-lg">{t("trips.login_title") || "Sign in for full access"}</h3>
                  <p className="text-sm text-gray-500 mt-1">{t("trips.login_desc") || "Sign in to see all your bookings in one place, track flight status, and access your complete travel history."}</p>
                </div>
                <Button
                  onClick={() => openLoginDialog()}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
                  data-testid="button-login-from-trips"
                >
                  {t("nav.signin") || "Sign In"}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {!authLoading && user && (
          <>
            <BookingLookupSection reference={lookupReference} onReferenceChange={setLookupReference} />

            {bookingsError && (
              <Card className="bg-white border-red-200 shadow-sm rounded-[5px]" data-testid="card-bookings-error">
                <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
                  <AlertCircle className="h-10 w-10 text-red-400" />
                  <div>
                    <h3 className="font-bold text-gray-900 text-lg">{L.load_error_title}</h3>
                    <p className="text-sm text-gray-500 mt-1">{L.load_error_desc}</p>
                  </div>
                  <Button onClick={() => refetchBookings()} className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-[5px]" data-testid="button-retry-bookings">
                    <RefreshCw className="h-4 w-4 mr-2" /> {L.retry}
                  </Button>
                </CardContent>
              </Card>
            )}

            {bookingsLoading && (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <Card key={i} className="bg-white border-gray-200 rounded-[5px]">
                    <CardContent className="p-5">
                      <div className="animate-pulse flex items-center gap-4">
                        <div className="h-11 w-11 rounded-[5px] bg-gray-200" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-48 bg-gray-200 rounded" />
                          <div className="h-3 w-32 bg-gray-100 rounded" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {!bookingsLoading && !bookingsError && (!bookings || bookings.length === 0) && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Card className="bg-white border-gray-200 shadow-sm rounded-[5px]">
                  <CardContent className="p-10 flex flex-col items-center text-center space-y-4">
                    <div className="h-16 w-16 rounded-full bg-gray-50 flex items-center justify-center border border-blue-100">
                      <Plane className="h-7 w-7 text-gray-300" />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-700 text-lg">{t("trips.no_trips") || "No trips yet"}</h3>
                      <p className="text-sm text-gray-500 mt-1">{t("trips.no_trips_desc") || "When you book a flight, it will appear here with all the details."}</p>
                    </div>
                    <Button onClick={() => setLocation("/")} className="bg-blue-600 hover:bg-blue-700 text-white font-bold" data-testid="button-search-flights">
                      <Plane className="h-4 w-4 mr-2" />
                      {t("trips.search_flights") || "Search Flights"}
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {!bookingsLoading && bookings && bookings.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">
                    {t("trips.your_bookings") || "Your Bookings"} ({bookings.length})
                  </h2>
                </div>
                {bookings.map((b) => (
                  simulationMode === "senior" ? (
                    <SeniorTripCard key={b.id} booking={b} />
                  ) : (
                    <StandardTripCard key={b.id} booking={b} />
                  )
                ))}
              </div>
            )}
          </>
        )}

        <Separator className="bg-gray-200 my-8" />

        <Card className="bg-white border-gray-200 shadow-sm rounded-[5px]" data-testid="card-agency-contact">
          <CardContent className="p-6">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-500" />
              {t("confirm.agency_title") || "Need Help? Contact Us"}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                  <Mail className="h-4 w-4 text-blue-500" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">{L.email}</div>
                  <a href={`mailto:${AGENCY_EMAIL}`} className="text-sm font-medium text-blue-600 hover:underline" data-testid="link-contact-email">{AGENCY_EMAIL}</a>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                  <Phone className="h-4 w-4 text-blue-500" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">WhatsApp</div>
                  <a href={whatsAppHref} target="_blank" rel="noreferrer" className="text-sm font-medium text-blue-600 hover:underline" data-testid="link-contact-phone">{AGENCY_WHATSAPP_DISPLAY}</a>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                  <MapPin className="h-4 w-4 text-blue-500" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">{t("confirm.agency_location") || "Localização"}</div>
                  <span className="text-sm font-medium text-gray-700">New Jersey, USA</span>
                </div>
              </div>
            </div>
            <div className="mt-4 p-3 rounded-[5px] bg-amber-50 border border-amber-100">
              <p className="text-xs text-amber-700 flex items-start gap-2">
                <HelpCircle className="h-4 w-4 shrink-0 mt-0.5" />
                {t("trips.contact_note") || "For changes, cancellations, or baggage questions, contact us at least 24 hours before your flight departure. We're here to help!"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
