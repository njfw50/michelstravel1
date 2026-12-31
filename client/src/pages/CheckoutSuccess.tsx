// Textos provisórios desta tela aguardam revisão final do Marcos (comunicação)
// e do Léo (design). Marcador interno nunca aparece na tela do cliente.
import { useLocation } from "wouter";
import { openMia } from "@/components/MiaDock";
import { JourneyProgress } from "@/components/JourneyProgress";
import { JourneyHeader } from "@/components/JourneyHeader";
import { useBooking } from "@/hooks/use-bookings";
import { loadBookingProof, saveBookingProof } from "@/lib/booking-proof";
import { miaBookingState, miaBookingTextKey } from "@/lib/mia-booking-status";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  CheckCircle,
  Copy,
  Check,
  Plane,
  Clock,
  Users,
  CreditCard,
  Mail,
  Phone,
  Printer,
  Home,
  Briefcase,
  Info,
  MapPin,
  Building2,
  Luggage,
  ArrowRight,
  Calendar,
  User,
  Globe,
  Shield,
  Receipt,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { SEO } from "@/components/SEO";
import {
  AGENCY_EMAIL,
  AGENCY_WHATSAPP_DISPLAY,
  buildWhatsAppHref,
  buildWhatsAppMessage,
} from "@/lib/contact";

const formatDuration = (duration: string) => {
  if (!duration) return "";
  const hoursMatch = duration.match(/(\d+)H/);
  const minutesMatch = duration.match(/(\d+)M/);
  const hours = hoursMatch ? hoursMatch[1] : "0";
  const minutes = minutesMatch ? minutesMatch[1] : "0";
  return `${hours}h ${minutes}m`;
};

const formatCurrency = (amount: string, currency: string) => {
  const num = parseFloat(amount);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
  }).format(num);
};

const formatDateTime = (iso: string) => {
  try {
    return format(parseISO(iso), "MMM dd, yyyy 'at' HH:mm");
  } catch {
    return iso;
  }
};

const formatTime = (iso: string) => {
  try {
    return format(parseISO(iso), "HH:mm");
  } catch {
    return iso;
  }
};

const formatDate = (iso: string) => {
  try {
    return format(parseISO(iso), "EEE, MMM dd, yyyy");
  } catch {
    return iso;
  }
};

function SegmentCard({ segment, t }: { segment: any; t: (k: string) => string }) {
  const dur = segment.duration?.startsWith("P") ? formatDuration(segment.duration) : segment.duration;
  return (
    <div className="flex items-center gap-3 py-3 border-b border-gray-100 last:border-0">
      <div className="flex-1">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="text-center min-w-[70px]">
            <div className="text-lg font-bold text-gray-900">{formatTime(segment.departureTime)}</div>
            <div className="text-xs text-gray-500 font-semibold uppercase">{segment.originCode}</div>
            {segment.originTerminal && <div className="text-[10px] text-gray-400">Terminal {segment.originTerminal}</div>}
          </div>
          <div className="flex flex-col items-center px-2 flex-1 max-w-[140px]">
            <div className="text-[11px] text-gray-500 flex items-center gap-1">
              <Clock className="h-3 w-3" />{dur}
            </div>
            <div className="w-full h-[1px] bg-gray-200 my-1 relative">
              <Plane className="h-3 w-3 text-blue-500 rotate-90 absolute left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
            <div className="text-[11px] text-gray-400">{segment.flightNumber}</div>
          </div>
          <div className="text-center min-w-[70px]">
            <div className="text-lg font-bold text-gray-900">{formatTime(segment.arrivalTime)}</div>
            <div className="text-xs text-gray-500 font-semibold uppercase">{segment.destinationCode}</div>
            {segment.destinationTerminal && <div className="text-[10px] text-gray-400">Terminal {segment.destinationTerminal}</div>}
          </div>
        </div>
        <div className="text-[11px] text-gray-400 mt-1 text-center flex items-center justify-center gap-1 flex-wrap">
          <span>{segment.carrierName}</span>
          {segment.aircraftType && <span>· {segment.aircraftType}</span>}
        </div>
      </div>
    </div>
  );
}

function ProcessingScreen({ t }: { t: (k: string) => string }) {
  const [currentStep, setCurrentStep] = useState(0);
  const steps = [
    { icon: CreditCard, label: t("confirm.processing_step1") || "Verifying payment..." },
    { icon: Shield, label: t("confirm.processing_step2") || "Confirming with the airline..." },
    { icon: Plane, label: t("confirm.processing_step3") || "Issuing your ticket..." },
    { icon: Mail, label: t("confirm.processing_step4") || "Preparing confirmation..." },
  ];

  useEffect(() => {
    const timers = steps.map((_, idx) =>
      setTimeout(() => setCurrentStep(idx), idx * 1200)
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="mt-journey min-h-screen flex flex-col items-center justify-center gap-4 p-4">
      <div className="w-full max-w-md"><JourneyProgress current={6} /></div>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md"
      >
        <Card className="bg-[#0a1f4d] border-white/20 shadow-2xl rounded-[5px] overflow-visible">
          <CardContent className="pt-10 pb-10 px-8 flex flex-col items-center text-center space-y-8">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="h-16 w-16 rounded-full bg-blue-50 flex items-center justify-center border-2 border-blue-200"
            >
              <Plane className="h-8 w-8 text-blue-600" />
            </motion.div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-gray-900">
                {t("confirm.processing_title") || "Processing Your Booking"}
              </h1>
              <p className="text-gray-500 text-sm">
                {t("confirm.processing_subtitle") || "Please wait while we finalize everything..."}
              </p>
            </div>

            <div className="w-full space-y-3">
              {steps.map((step, idx) => {
                const StepIcon = step.icon;
                const isActive = idx === currentStep;
                const isDone = idx < currentStep;
                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: idx <= currentStep ? 1 : 0.3, x: 0 }}
                    transition={{ delay: idx * 0.15, duration: 0.3 }}
                    className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                      isActive ? "bg-blue-50 border border-blue-200" :
                      isDone ? "bg-emerald-50 border border-emerald-200" :
                      "bg-gray-50 border border-gray-100"
                    }`}
                  >
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                      isDone ? "bg-emerald-100" :
                      isActive ? "bg-blue-100" :
                      "bg-gray-100"
                    }`}>
                      {isDone ? (
                        <CheckCircle className="h-4 w-4 text-emerald-600" />
                      ) : isActive ? (
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                        >
                          <StepIcon className="h-4 w-4 text-blue-600" />
                        </motion.div>
                      ) : (
                        <StepIcon className="h-4 w-4 text-gray-400" />
                      )}
                    </div>
                    <span className={`text-sm font-medium ${
                      isDone ? "text-emerald-700" :
                      isActive ? "text-blue-700" :
                      "text-gray-400"
                    }`}>
                      {step.label}
                    </span>
                  </motion.div>
                );
              })}
            </div>

            <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
              <motion.div
                className="h-full bg-blue-600 rounded-full"
                initial={{ width: "0%" }}
                animate={{ width: `${((currentStep + 1) / steps.length) * 100}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              />
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

/* Lote 3 (21/dez/2026): a tela só afirma o que o status real prova.
   Título/subtítulo/total seguem o mesmo estado da MIA
   (issued / paid_pending_issuance / awaiting / attention). */
const CONFIRM_L = {
  pt: {
    title_issued: "Bilhete emitido!", sub_issued: "Pagamento confirmado e bilhete emitido. Guarde seu código MT e o localizador da companhia.",
    title_paid: "Pagamento confirmado", sub_paid: "Recebemos seu pagamento. A emissão do bilhete ainda está em andamento — avisaremos assim que for emitido.",
    title_awaiting: "Reserva em andamento", sub_awaiting: "Ainda aguardamos a confirmação do pagamento e da emissão. Guarde seu código MT.",
    title_attention: "Reserva precisa de atenção", sub_attention: "O status desta reserva mudou. Fale com a Michel's Travel antes de viajar.",
    total_booking: "Total da reserva", locator: "Localizador da companhia (PNR)", ticket: "Número do bilhete eletrônico",
    baggage: "Bagagem", checked: "despachada(s)", carry: "de mão", fare_rules: "Regras da tarifa",
    refund_ok: "Reembolso antes da partida: permitido", refund_no: "Reembolso antes da partida: não permitido pela tarifa",
    change_ok: "Alteração antes da partida: permitida", change_no: "Alteração antes da partida: não permitida pela tarifa",
    fee: "com taxa de", status_pending: "Pendente", status_cancelled: "Cancelada", status_refunded: "Reembolsada",
    status_completed: "Concluída", status_issued: "Bilhete emitido", view_booking: "Ver minha reserva",
    mia_sent: "Confirmação enviada para o seu e-mail. Guarde também seu código MT.",
  },
  en: {
    title_issued: "Ticket issued!", sub_issued: "Payment confirmed and ticket issued. Keep your MT code and the airline locator.",
    title_paid: "Payment confirmed", sub_paid: "We received your payment. Ticket issuance is still in progress — we will let you know as soon as it is issued.",
    title_awaiting: "Booking in progress", sub_awaiting: "We are still waiting for payment and issuance confirmation. Keep your MT code.",
    title_attention: "Booking needs attention", sub_attention: "This booking's status has changed. Please contact Michel's Travel before traveling.",
    total_booking: "Booking total", locator: "Airline locator (PNR)", ticket: "E-ticket number",
    baggage: "Baggage", checked: "checked", carry: "carry-on", fare_rules: "Fare rules",
    refund_ok: "Refund before departure: allowed", refund_no: "Refund before departure: not allowed by the fare",
    change_ok: "Changes before departure: allowed", change_no: "Changes before departure: not allowed by the fare",
    fee: "with a fee of", status_pending: "Pending", status_cancelled: "Cancelled", status_refunded: "Refunded",
    status_completed: "Completed", status_issued: "Ticket issued", view_booking: "View my booking",
    mia_sent: "Confirmation sent to your email. Please also keep your MT code.",
  },
  es: {
    title_issued: "¡Billete emitido!", sub_issued: "Pago confirmado y billete emitido. Guarde su código MT y el localizador de la aerolínea.",
    title_paid: "Pago confirmado", sub_paid: "Recibimos su pago. La emisión del billete aún está en curso — le avisaremos en cuanto sea emitido.",
    title_awaiting: "Reserva en curso", sub_awaiting: "Aún esperamos la confirmación del pago y de la emisión. Guarde su código MT.",
    title_attention: "La reserva necesita atención", sub_attention: "El estado de esta reserva cambió. Hable con Michel's Travel antes de viajar.",
    total_booking: "Total de la reserva", locator: "Localizador de la aerolínea (PNR)", ticket: "Número del billete electrónico",
    baggage: "Equipaje", checked: "facturada(s)", carry: "de mano", fare_rules: "Reglas de la tarifa",
    refund_ok: "Reembolso antes de la salida: permitido", refund_no: "Reembolso antes de la salida: no permitido por la tarifa",
    change_ok: "Cambios antes de la salida: permitidos", change_no: "Cambios antes de la salida: no permitidos por la tarifa",
    fee: "con un cargo de", status_pending: "Pendiente", status_cancelled: "Cancelada", status_refunded: "Reembolsada",
    status_completed: "Completada", status_issued: "Billete emitido", view_booking: "Ver mi reserva",
    mia_sent: "Confirmación enviada a su correo. Guarde también su código MT.",
  },
} as const;

/* Número real de e-ticket: 10+ dígitos (o "1" de teste nunca aparece). */
function realTicketNumbers(raw: unknown): string[] {
  return String(raw || "").split(",").map((x) => x.trim())
    .filter((x) => /^\d{10,}$/.test(x.replace(/[\s-]/g, "")));
}

/* Tela final em modo teste (Marcos #1, 30/dez/2026): simulação concluída,
   sem localizador, sem QR, sem "confirmado", sem bilhete emitido, sem
   código MT, sem imprimir/recibo/e-ticket. Substitui a confirmação toda. */
function SimulationCompleteScreen({ t, onHome }: { t: (k: string) => string; onHome: () => void }) {
  return (
    <div className="mt-journey min-h-screen flex items-center justify-center p-4" data-testid="screen-simulation-complete">
      <Card className="w-full max-w-xl bg-[#0a1f4d] border-amber-400/50 shadow-2xl rounded-[5px]">
        <CardContent className="pt-10 pb-10 px-6 sm:px-10 flex flex-col items-center text-center space-y-5">
          <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-20 w-20 object-contain" />
          {/* Banner completo já vem fixo no topo (App, telas de voo). */}
          <ShieldCheck className="h-10 w-10 text-amber-400" />
          <h1 className="text-2xl sm:text-3xl font-bold text-white" data-testid="text-simulation-complete">
            {t("site.test_mode_simulation_title")}
          </h1>
          <p className="text-[#dbe7ff] text-base leading-relaxed" data-testid="text-simulation-body">
            {t("site.test_mode_simulation_body")}
          </p>
          <Button onClick={onHome} className="rounded-[5px] px-8 py-6 text-base font-bold" data-testid="button-simulation-home">
            <Home className="mr-2 h-5 w-5" />
            {t("confirm.back_home") || "Back to Home"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CheckoutSuccess() {
  const [_, setLocation] = useLocation();
  const { t, language } = useI18n();
  const L = CONFIRM_L[language] || CONFIRM_L.pt;
  const { toast } = useToast();
  const whatsAppHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      topic: t("confirm.whatsapp_help_topic") || "Ajuda apos a reserva",
      details: [t("confirm.whatsapp_help_details") || "Pagina: Checkout success"],
    }),
  );
  const [copied, setCopied] = useState(false);
  const [miaEmail, setMiaEmail] = useState<"idle" | "queued" | "sent" | "no" | "error">("idle");
  const [showProcessing, setShowProcessing] = useState(() => {
    // Spinner só vindo do pagamento; reabrir reserva confirmada nunca mostra.
    try { const f = sessionStorage.getItem("mt-just-paid"); sessionStorage.removeItem("mt-just-paid"); return !!f; } catch { return false; }
  });
  const [refInput, setRefInput] = useState(urlReferenceInit());
  const [emailInput, setEmailInput] = useState("");
  function urlReferenceInit(){ try { return new URLSearchParams(window.location.search).get("reference") || ""; } catch { return ""; } }

  const searchParams = new URLSearchParams(window.location.search);
  // bookingId é UUID: parseInt() aqui fazia a confirmação nunca carregar.
  const bookingId = searchParams.get("bookingId") || "";
  const urlReference = searchParams.get("reference") || "";
  const urlEmail = searchParams.get("email") || "";
  const proof = loadBookingProof(bookingId) || (urlReference && urlEmail ? { bookingId, referenceCode: urlReference, contactEmail: urlEmail } : null);
  const proofBody = proof
    ? { referenceCode: proof.referenceCode, contactEmail: proof.contactEmail }
    : undefined;

  const { data: booking, isLoading, error, refetch } = useBooking(bookingId, proof);
  const { data: testModeData, isLoading: testModeLoading } = useQuery<{ testMode: boolean }>({
    queryKey: ["/api/test-mode"],
  });
  /* Modo da reserva manda (voo de teste continua simulação mesmo se o
     site virar produção depois); sem flag na reserva, vale o modo atual. */
  const bookingTestFlag = (booking?.flightData as any)?.testMode ?? (booking?.flightData as any)?._testMode;
  const isTestBooking = typeof bookingTestFlag === "boolean" ? bookingTestFlag : !!testModeData?.testMode;
  const emailSentRef = useRef(false);
  const verifiedRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowProcessing(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (booking && bookingId && !verifiedRef.current) {
      /* Simulação não verifica pagamento nem envia e-mail de confirmação. */
      const flag = (booking.flightData as any)?.testMode ?? (booking.flightData as any)?._testMode;
      if (flag === true || (typeof flag !== "boolean" && (testModeLoading || testModeData?.testMode))) return;
      verifiedRef.current = true;

      if (booking.status === 'confirmed') {
        if (!emailSentRef.current) {
          emailSentRef.current = true;
          fetch(`/api/bookings/${bookingId}/send-confirmation`, {
            method: "POST",
            credentials: "include",
            headers: proofBody ? { "Content-Type": "application/json" } : undefined,
            body: proofBody ? JSON.stringify(proofBody) : undefined,
          }).catch(() => {});
        }
      } else {
        let attempts = 0;
        const maxAttempts = 5;
        let cancelled = false;
        const verify = () => {
          fetch(`/api/bookings/${bookingId}/verify-payment`, {
            method: "POST",
            credentials: "include",
            headers: proofBody ? { "Content-Type": "application/json" } : undefined,
            body: proofBody ? JSON.stringify(proofBody) : undefined,
          })
            .then(res => res.json())
            .then(data => {
              if (cancelled) return;
              if (data.verified) {
                refetch();
                if (!emailSentRef.current) {
                  emailSentRef.current = true;
                  fetch(`/api/bookings/${bookingId}/send-confirmation`, {
                    method: "POST",
                    credentials: "include",
                    headers: proofBody ? { "Content-Type": "application/json" } : undefined,
                    body: proofBody ? JSON.stringify(proofBody) : undefined,
                  }).catch(() => {});
                }
              } else if (attempts < maxAttempts) {
                attempts++;
                setTimeout(verify, 2000);
              } else {
                // Esgotou: mostra o status real (pendente honesto),
                // nunca "confirmado" por presunção.
                refetch();
              }
            })
            .catch(() => {
              if (cancelled) return;
              if (attempts < maxAttempts) {
                attempts++;
                setTimeout(verify, 2000);
              } else {
                refetch();
              }
            });
        };
        // Retorno do redirect (3DS) ou aba fechada após pagar: reserva
        // direta pendente dispara o book (dono conferido no servidor,
        // idempotente) ANTES do verify — verify sozinho nunca emite o
        // direto. Book ok: relê a reserva e pede o e-mail; book falhou
        // ou não é direta: segue o verify normal.
        const recoverDirectThenVerify = async () => {
          const isDirectPending =
            (booking as any).checkoutMode === "direct" &&
            booking.bookingType === "flight" &&
            booking.status === "pending";
          if (isDirectPending) {
            try {
              const r = await fetch("/api/flights/direct/book", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId }),
              });
              if (cancelled) return;
              if (r.ok) {
                refetch();
                if (!emailSentRef.current) {
                  emailSentRef.current = true;
                  fetch(`/api/bookings/${bookingId}/send-confirmation`, {
                    method: "POST",
                    credentials: "include",
                    headers: proofBody ? { "Content-Type": "application/json" } : undefined,
                    body: proofBody ? JSON.stringify(proofBody) : undefined,
                  }).catch(() => {});
                }
                return;
              }
            } catch { /* cai no verify abaixo */ }
            if (cancelled) return;
          }
          verify();
        };
        recoverDirectThenVerify();
        return () => { cancelled = true; };
      }
    }
  }, [booking, bookingId, refetch, testModeData?.testMode, testModeLoading]);

  const handleCopyRef = () => {
    if (booking?.referenceCode) {
      navigator.clipboard.writeText(booking.referenceCode);
      setCopied(true);
      toast({
        title: t("confirm.copied") || "Copied!",
        description: t("confirm.copied_desc") || "Reference code copied to clipboard.",
      });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!bookingId) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-white border-gray-200 shadow-xl rounded-[5px]">
          <CardContent className="pt-10 pb-10 px-6 flex flex-col items-center text-center space-y-4">
            <Info className="h-12 w-12 text-gray-400" />
            <h1 className="text-xl font-bold text-gray-900" data-testid="text-no-booking">
              {t("confirm.no_booking") || "No booking found"}
            </h1>
            <p className="text-gray-500 text-sm">
              {t("confirm.no_booking_desc") || "We couldn't find a booking ID in the URL."}
            </p>
            <Button onClick={() => setLocation("/")} data-testid="button-home-fallback">
              {t("confirm.back_home") || "Back to Home"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (booking && isTestBooking) {
    return <SimulationCompleteScreen t={t} onHome={() => setLocation("/")} />;
  }

  /* Em teste (ou modo ainda carregando) nunca mostrar passos de emissão. */
  if ((testModeData?.testMode || testModeLoading) &&
      (isLoading || !booking || (typeof bookingTestFlag !== "boolean" && testModeLoading))) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4" data-testid="loading-checkout">
        <Loader2 className="h-10 w-10 animate-spin text-amber-400" />
      </div>
    );
  }

  if (showProcessing && (isLoading || !booking || booking.status !== "confirmed")) {
    return <ProcessingScreen t={t} />;
  }

  if (error || !booking) {
    return (
      <div className="mt-journey min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-[#0a1f4d] border-white/20 shadow-xl rounded-[5px]">
          <CardContent className="pt-8 pb-8 px-6 flex flex-col items-center text-center space-y-4">
            <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-20 w-20 object-contain" />
            <h1 className="text-xl font-bold text-white" data-testid="text-booking-error">
              {t("confirm.proof_title") || "Confirme sua reserva"}
            </h1>
            <p className="text-[#dbe7ff] text-sm">
              {t("confirm.proof_desc") || "Para sua segurança, informe o código da reserva (MT-...) e o e-mail usado na compra."}
            </p>
            <input value={refInput} onChange={(e)=>setRefInput(e.target.value)} placeholder="MT-XXXXXX" className="w-full rounded-[5px] px-3 py-2 text-gray-900" data-testid="input-proof-reference" />
            <input value={emailInput} onChange={(e)=>setEmailInput(e.target.value)} placeholder="E-mail da compra" type="email" className="w-full rounded-[5px] px-3 py-2 text-gray-900" data-testid="input-proof-email" />
            <Button className="w-full" data-testid="button-proof-submit" onClick={() => {
              const ref = refInput.trim().toUpperCase(); const em = emailInput.trim();
              if (!ref || !em) return;
              saveBookingProof({ bookingId, referenceCode: ref, contactEmail: em });
              window.location.href = `/checkout/success?bookingId=${encodeURIComponent(bookingId)}&reference=${encodeURIComponent(ref)}&email=${encodeURIComponent(em)}`;
            }}>{t("confirm.proof_button") || "Ver minha reserva"}</Button>
            <a href={whatsAppHref} target="_blank" rel="noreferrer" className="text-[#dbe7ff] text-sm underline">WhatsApp {AGENCY_WHATSAPP_DISPLAY}</a>
            <Button variant="outline" onClick={() => setLocation("/")} data-testid="button-home-error">
              {t("confirm.back_home") || "Back to Home"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const flight = booking.flightData as any;
  const passengers = (booking.passengerDetails as any[]) || [];
  const slices = flight?.slices || [];
  const hasSlices = slices.length > 0;
  const bookingState = miaBookingState(booking);
  const paid = bookingState === "issued" || bookingState === "paid_pending_issuance";
  const headerTitle = bookingState === "issued" ? L.title_issued
    : bookingState === "paid_pending_issuance" ? L.title_paid
    : bookingState === "attention" ? L.title_attention : L.title_awaiting;
  const headerSub = bookingState === "issued" ? L.sub_issued
    : bookingState === "paid_pending_issuance" ? L.sub_paid
    : bookingState === "attention" ? L.sub_attention : L.sub_awaiting;
  const totalLabel = paid ? (t("confirm.total_paid") || "Total pago") : L.total_booking;
  const statusLabel = bookingState === "issued" ? L.status_issued
    : booking.status === "confirmed" ? (t("confirm.confirmed") || "Confirmado")
    : booking.status === "completed" ? L.status_completed
    : booking.status === "cancelled" || booking.status === "canceled" ? L.status_cancelled
    : booking.status === "refunded" ? L.status_refunded : L.status_pending;
  const pnr = (booking as any).bookingReference || booking.duffelBookingReference || null;
  const ticketNumbers = realTicketNumbers(booking.ticketNumber);
  const baggages: any[] = flight?.passengers?.[0]?.baggages || slices[0]?.baggages || [];
  const checkedQty = baggages.filter((b) => b.type === "checked").reduce((n, b) => n + (b.quantity || 0), 0);
  const carryQty = baggages.filter((b) => b.type === "carry_on").reduce((n, b) => n + (b.quantity || 0), 0);
  const conditions = flight?.conditions || {};
  const fareLine = (rule: any, ok: string, no: string) => !rule ? null
    : rule.allowed
      ? `${ok}${rule.penaltyAmount ? ` (${L.fee} ${formatCurrency(String(rule.penaltyAmount), rule.penaltyCurrency || booking.currency || "USD")})` : ""}`
      : no;

  return (
    <>
      <style>{`
        /* Identidade Michel's Travel: fundo royal profundo, cartoes escuros
           de contraste forte (ordem presidente 18/dez 23:45).
           Coral nunca sobre royal sem contraste. */
        .mt-success { background: linear-gradient(180deg,#04122e 0%,#0a2470 55%,#04122e 100%); }
        .mt-success .bg-white { background:#0a1f4d !important; }
        .mt-success .bg-gray-50 { background:rgba(255,255,255,.08) !important; }
        .mt-success .bg-blue-50 { background:rgba(255,255,255,.10) !important; }
        .mt-success .border-gray-200,.mt-success .border-gray-100,.mt-success .border-blue-200,.mt-success .border-blue-100 { border-color:rgba(255,255,255,.18) !important; }
        .mt-success .text-gray-900 { color:#ffffff !important; }
        .mt-success .text-gray-600,.mt-success .text-gray-500 { color:#dbe7ff !important; }
        .mt-success .text-gray-400 { color:#a9c0ee !important; }
        .mt-success .text-blue-700,.mt-success .text-blue-600,.mt-success .text-blue-900 { color:#ffffff !important; }
        .mt-success .bg-gray-100 { background:rgba(255,255,255,.14) !important; }
        .mt-success .text-gray-700 { color:#eef3ff !important; }
        @media print {
          .mt-success { background:white !important; }
          .mt-success .bg-white,.mt-success .bg-gray-50,.mt-success .bg-blue-50 { background:white !important; }
          .mt-success .text-gray-900,.mt-success .text-gray-600,.mt-success .text-gray-500,.mt-success .text-gray-400,.mt-success .text-blue-700,.mt-success .text-blue-600,.mt-success .text-blue-900 { color:#111827 !important; }
          .no-print { display: none !important; }
          body { background: white !important; }
          .print-container { box-shadow: none !important; border: none !important; max-width: 100% !important; }
          .print-container > *:not(.print-doc) { display: none !important; }
          .print-doc { display: block !important; color: #111827 !important; }
        }
      `}</style>

      <SEO title={headerTitle} description={headerSub} path="/checkout/success" noindex={true} />
      <div className="mt-journey mt-success min-h-screen w-full py-3 px-2 sm:px-4 lg:px-6">
        <div className="mx-auto mb-3 w-full max-w-[1920px]"><JourneyHeader step={6} /></div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 print-container items-stretch"
        >
          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full lg:col-span-2 xl:col-span-3" data-testid="card-success-header">
            <CardContent className="py-4 px-4 grid grid-cols-1 md:grid-cols-[auto_1fr_auto] items-center gap-4">
              <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-20 w-20 object-contain mx-auto" data-testid="img-logo-oficial" />
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
              >
                <div className="hidden h-20 w-20 rounded-full bg-emerald-50 flex items-center justify-center border border-emerald-200">
                  <CheckCircle className="h-10 w-10 text-emerald-500" />
                </div>
              </motion.div>

              <div className="space-y-1 text-center md:text-left">
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900" data-testid="text-checkout-success">
                  {headerTitle}
                </h1>
                <p className="text-gray-500 text-sm">
                  {headerSub}
                </p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-md px-6 py-3 w-full md:w-auto text-center" data-testid="card-reference-code">
                <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider mb-1">
                  {t("confirm.ref_code") || "Booking Reference"}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-2xl md:text-3xl font-bold text-blue-700 tracking-widest font-mono" data-testid="text-reference-code">
                    {booking.referenceCode || "N/A"}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={handleCopyRef}
                    className="no-print text-blue-500"
                    data-testid="button-copy-reference"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <p className="text-xs text-gray-400 md:col-span-3 text-center" data-testid="text-code-meaning">
                {t("confirm.code_meaning") || "MT é Michel's Travel; as letras seguintes são o localizador da companhia aérea."}
              </p>
              <p className="text-xs text-gray-400 md:col-span-3 text-center">
                {t("confirm.save_ref") || "Guarde seu código de referência: é com ele que você consulta sua reserva em Minhas Viagens e fala com a Michel's Travel."}
              </p>
              <div className="md:col-span-3 grid grid-cols-2 lg:grid-cols-4 gap-2 text-left" data-testid="strip-resumo-concreto">
                <div className="bg-gray-50 rounded-[5px] px-3 py-2"><p className="text-[11px] uppercase tracking-wide text-gray-400">{t("confirm.flight_details") || "Voo"}</p><p className="font-bold text-gray-900">{flight.airline || ""} {flight.flightNumber || ""} · {flight.origin || ""} → {flight.destination || ""}</p><p className="text-xs text-gray-500">{flight.departureTime ? formatDateTime(flight.departureTime) : ""}</p></div>
                <div className="bg-gray-50 rounded-[5px] px-3 py-2"><p className="text-[11px] uppercase tracking-wide text-gray-400">{t("confirm.passengers") || "Passageiros"}</p><p className="font-bold text-gray-900">{passengers.map((p: any) => `${p.givenName || ""} ${p.familyName || ""}`.trim()).join(", ")}</p><p className="text-xs text-gray-500">{passengers.length} · {flight.cabinClass || ""}</p></div>
                <div className="bg-gray-50 rounded-[5px] px-3 py-2"><p className="text-[11px] uppercase tracking-wide text-gray-400">{totalLabel}</p><p className="font-bold text-gray-900 text-xl">{formatCurrency(booking.totalPrice, booking.currency || "USD")}</p><p className="text-xs text-gray-500">{booking.currency || "USD"} · {statusLabel}</p></div>
                <div className="bg-gray-50 rounded-[5px] px-3 py-2"><p className="text-[11px] uppercase tracking-wide text-gray-400">{t("confirm.agency_title") || "Ajuda"}</p><p className="font-bold text-gray-900">WhatsApp (862) 350-1161</p><p className="text-xs text-gray-500">contato@michelstravel.com</p></div>
              </div>
            </CardContent>
          </Card>

          {(pnr || ticketNumbers.length > 0 || checkedQty > 0 || carryQty > 0 || conditions.refundBeforeDeparture || conditions.changeBeforeDeparture) && (
          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full lg:col-span-2 xl:col-span-3" data-testid="card-codes-baggage">
            <CardContent className="py-4 px-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {pnr && (
                <div className="bg-gray-50 rounded-[5px] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">{L.locator}</p>
                  <p className="font-mono font-bold text-gray-900 text-2xl tracking-widest" data-testid="text-airline-pnr">{pnr}</p>
                </div>
              )}
              {ticketNumbers.length > 0 && (
                <div className="bg-gray-50 rounded-[5px] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">{L.ticket}</p>
                  {ticketNumbers.map((n) => <p key={n} className="font-mono font-bold text-gray-900" data-testid="text-ticket-number">{n}</p>)}
                </div>
              )}
              {(checkedQty > 0 || carryQty > 0) && (
                <div className="bg-gray-50 rounded-[5px] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">{L.baggage}</p>
                  <p className="font-bold text-gray-900" data-testid="text-baggage">
                    {[checkedQty > 0 ? `${checkedQty}× ${L.checked}` : null, carryQty > 0 ? `${carryQty}× ${L.carry}` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
              )}
              {(conditions.refundBeforeDeparture || conditions.changeBeforeDeparture) && (
                <div className="bg-gray-50 rounded-[5px] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">{L.fare_rules}</p>
                  {fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no) && <p className="text-sm text-gray-600">{fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no)}</p>}
                  {fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no) && <p className="text-sm text-gray-600">{fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no)}</p>}
                </div>
              )}
            </CardContent>
          </Card>
          )}

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full no-print" data-testid="card-mia-flashcard">
            <CardContent className="py-4 px-4 h-full space-y-4 text-center">
              {/* MIA só confirma pagamento+emissão com status real
                  (presidente 21/dez/2026 09:09), nunca texto fixo. */}
              <p className="text-base font-semibold text-gray-900" data-testid="text-mia-confirm-status">
                {t(
                  miaBookingTextKey("confirm.mia_intro", miaBookingState(booking), pnr),
                  pnr ? { locator: pnr } : undefined,
                )}
              </p>
              {miaEmail === "idle" && (
                <>
                  <p className="text-lg font-bold text-gray-900">{t("confirm.mia_ask_email") || "Você quer que eu te envie a confirmação por e-mail?"}</p>
                  <div className="flex gap-3 justify-center">
                    <Button className="flex-1 max-w-[180px] rounded-[5px] bg-emerald-600 text-white py-6 text-lg font-bold" data-testid="button-mia-email-yes"
                      onClick={() => {
                        fetch(`/api/bookings/${booking.id}/request-confirmation-email`, {
                          method: "POST", credentials: "include",
                          headers: proofBody ? { "Content-Type": "application/json" } : undefined,
                          body: proofBody ? JSON.stringify(proofBody) : undefined,
                        }).then(async r => { if (!r.ok) throw new Error(); const d = await r.json().catch(() => ({})); setMiaEmail(d?.sent ? "sent" : "queued"); })
                          .catch(() => setMiaEmail("error"));
                      }}>
                      {t("confirm.yes") || "Sim"}
                    </Button>
                    <Button variant="outline" className="flex-1 max-w-[180px] rounded-[5px] py-6 text-lg font-bold" data-testid="button-mia-email-no"
                      onClick={() => setMiaEmail("no")}>
                      {t("confirm.no") || "Não"}
                    </Button>
                  </div>
                </>
              )}
              {miaEmail === "sent" && <p className="text-sm text-gray-600" data-testid="text-mia-sent">{L.mia_sent}</p>}
              {miaEmail === "queued" && <p className="text-sm text-gray-600" data-testid="text-mia-queued">{t("confirm.mia_queued") || "Pedido registrado. Assim que nosso envio de e-mail estiver ativo, sua confirmação sai para o seu e-mail. Guarde seu código MT."}</p>}
              {miaEmail === "no" && <p className="text-sm text-gray-600">{t("confirm.mia_no_thanks") || "Tudo bem. Seu código MT fica guardado aqui e em Minhas Viagens."}</p>}
              {miaEmail === "error" && <p className="text-sm text-gray-600">{t("confirm.mia_email_error") || "Não consegui registrar agora. Fale com a gente no WhatsApp."}</p>}
            </CardContent>
          </Card>

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full xl:col-span-2" data-testid="card-flight-details">
            <CardContent className="py-4 px-4 h-full space-y-3">
              <div className="flex items-center gap-2">
                <Plane className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900">
                  {t("confirm.flight_details") || "Flight Details"}
                </h2>
              </div>

              {!hasSlices ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-4">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900" data-testid="text-departure-time">{formatTime(flight.departureTime)}</div>
                      <div className="text-sm font-semibold text-gray-600 uppercase" data-testid="text-origin">{flight.origin}</div>
                      <div className="text-xs text-gray-400">{formatDate(flight.departureTime)}</div>
                    </div>
                    <div className="flex flex-col items-center flex-1 max-w-[200px]">
                      <div className="w-full h-[1px] bg-gray-200 relative my-2">
                        <Plane className="h-4 w-4 text-blue-500 rotate-90 absolute left-1/2 -translate-x-1/2 -translate-y-1/2" />
                      </div>
                      <div className="text-xs text-gray-500 flex items-center gap-1">
                        <span>{flight.airline}</span> · <span>{flight.flightNumber}</span>
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900" data-testid="text-arrival-time">{formatTime(flight.arrivalTime)}</div>
                      <div className="text-sm font-semibold text-gray-600 uppercase" data-testid="text-destination">{flight.destination}</div>
                      <div className="text-xs text-gray-400">{formatDate(flight.arrivalTime)}</div>
                    </div>
                  </div>
                  {flight.cabinClass && (
                    <div className="flex items-center gap-2">
                      <Badge className="text-xs bg-blue-50 text-blue-600 border-blue-200" data-testid="badge-cabin-class">
                        {flight.cabinClass}
                      </Badge>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {slices.map((slice: any, sliceIdx: number) => {
                    const sliceLabel = sliceIdx === 0
                      ? (t("confirm.outbound") || "Outbound")
                      : (t("confirm.return") || "Return");
                    const dur = slice.duration?.startsWith("P") ? formatDuration(slice.duration) : slice.duration;

                    return (
                      <div key={sliceIdx} data-testid={`card-slice-${sliceIdx}`}>
                        <div className="flex items-center gap-2 mb-3">
                          <Badge className="text-xs bg-blue-50 text-blue-600 border-blue-200">
                            {sliceLabel}
                          </Badge>
                          <span className="text-sm text-gray-600 font-semibold">
                            {slice.originCity || slice.originCode} <ArrowRight className="inline h-3 w-3" /> {slice.destinationCity || slice.destinationCode}
                          </span>
                          {dur && (
                            <span className="text-xs text-gray-400 flex items-center gap-1 ml-auto">
                              <Clock className="h-3 w-3" /> {dur}
                            </span>
                          )}
                        </div>

                        <div className="bg-gray-50 rounded-md p-3">
                          {slice.segments?.map((seg: any, segIdx: number) => (
                            <SegmentCard key={segIdx} segment={seg} t={t} />
                          ))}
                          {Array.isArray(slice.baggages) && slice.baggages.some((b: any) => (b.quantity || 0) > 0) && (
                            <p className="text-xs text-gray-500 mt-2 flex items-center gap-1.5">
                              <Luggage className="h-3.5 w-3.5" />
                              {slice.baggages.filter((b: any) => (b.quantity || 0) > 0)
                                .map((b: any) => `${b.quantity}× ${b.type === "carry_on" ? L.carry : L.checked}`).join(" · ")}
                            </p>
                          )}
                        </div>

                        {sliceIdx < slices.length - 1 && <Separator className="mt-4 bg-gray-200" />}
                      </div>
                    );
                  })}
                </div>
              )}

              {flight.cabinClass && hasSlices && (
                <div className="flex items-center gap-2 pt-1">
                  <Briefcase className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-600">
                    {t("confirm.cabin") || "Cabin Class"}:
                  </span>
                  <Badge className="text-xs bg-gray-100 text-gray-600 border-gray-200" data-testid="badge-cabin-class">
                    {flight.cabinClass}
                  </Badge>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full" data-testid="card-passengers">
            <CardContent className="py-4 px-4 h-full space-y-4">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900">
                  {t("confirm.passengers") || "Passengers"} ({passengers.length})
                </h2>
              </div>

              <div className="space-y-3">
                {passengers.map((pax: any, idx: number) => {
                  const typeLabel = pax.type === "child"
                    ? (t("confirm.child") || "Child")
                    : pax.type === "infant_without_seat"
                      ? (t("confirm.infant") || "Infant")
                      : (t("confirm.adult") || "Adult");

                  return (
                    <div
                      key={idx}
                      className="bg-gray-50 rounded-md p-4 space-y-2"
                      data-testid={`card-passenger-${idx}`}
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-blue-500" />
                          <span className="font-bold text-gray-900" data-testid={`text-passenger-name-${idx}`}>
                            {`${pax.givenName || ""} ${pax.familyName || ""}`.trim()}
                          </span>
                        </div>
                        <Badge className="text-[10px] bg-gray-100 text-gray-500 border-gray-200">
                          {typeLabel}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        {pax.email && (
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <Mail className="h-3 w-3" />
                            <span data-testid={`text-passenger-email-${idx}`}>{pax.email}</span>
                          </div>
                        )}
                        {pax.phoneNumber && (
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <Phone className="h-3 w-3" />
                            <span>{pax.phoneNumber}</span>
                          </div>
                        )}
                        {pax.bornOn && (
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <Calendar className="h-3 w-3" />
                            <span>{pax.bornOn}</span>
                          </div>
                        )}
                        {pax.gender && (
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <User className="h-3 w-3" />
                            <span>{pax.gender === "m" ? (t("confirm.male") || "Male") : (t("confirm.female") || "Female")}</span>
                          </div>
                        )}
                        {pax.documentType && pax.documentNumber && (
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <Briefcase className="h-3 w-3" />
                            <span>{pax.documentType}: {pax.documentNumber}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full" data-testid="card-price-summary">
            <CardContent className="py-4 px-4 h-full space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900">
                  {t("confirm.price_summary") || "Price Summary"}
                </h2>
              </div>

              <div className="bg-gray-50 rounded-md p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">{totalLabel}</span>
                  <span className="text-2xl font-bold text-gray-900" data-testid="text-total-price">
                    {formatCurrency(booking.totalPrice, booking.currency || "USD")}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>{t("confirm.currency_label") || "Currency"}</span>
                  <span data-testid="text-currency">{booking.currency || "USD"}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>{t("confirm.status_label") || "Status"}</span>
                  <Badge className={`text-[10px] border ${paid ? "bg-emerald-50 text-emerald-600 border-emerald-200" : bookingState === "attention" ? "bg-red-50 text-red-600 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`} data-testid="badge-status">
                    {statusLabel}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full" data-testid="card-important-info">
            <CardContent className="py-4 px-4 h-full space-y-4">
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-amber-500" />
                <h2 className="text-lg font-bold text-gray-900">
                  {t("confirm.important_info") || "Important Information"}
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-sm text-gray-600">
                <div className="flex items-start gap-2">
                  <Globe className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.checkin_notice") || "Online check-in is usually available 24-48 hours before departure. Please check your airline's website for specific check-in times."}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Luggage className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.baggage_notice") || "Baggage allowance varies by airline and fare class. Please review your airline's baggage policy before traveling. Additional fees may apply for checked luggage."}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Shield className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.id_notice") || "Ensure you carry a valid government-issued photo ID or passport for all flights. International travel requires a passport valid for at least 6 months beyond your travel date."}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Shield className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.noshow_notice") || "Se você não comparecer ao embarque (no-show), o voo é perdido e a tarifa pode não ter reembolso."}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Info className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.change_notice") || "Alteração e cancelamento seguem as regras da sua tarifa; fale com a Michel's Travel antes do voo."}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <p>{t("confirm.arrival_notice") || "We recommend arriving at the airport at least 2 hours before domestic flights and 3 hours before international flights."}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full xl:col-span-2" data-testid="card-agency-contact">
            <CardContent className="py-4 px-4 h-full space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900">
                  {t("confirm.agency_title") || "Need Help?"}
                </h2>
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-md p-4 space-y-2">
                <p className="font-bold text-blue-900 text-base">Michel&apos;s Travel</p>
                <div className="flex flex-col sm:flex-row gap-3 no-print">
                  <a href={whatsAppHref} target="_blank" rel="noreferrer" data-testid="button-contact-whatsapp"
                     className="flex-1 text-center rounded-[5px] bg-emerald-600 px-4 py-3 font-bold text-white">
                    {t("confirm.contact_whatsapp") || "Falar no WhatsApp"} {AGENCY_WHATSAPP_DISPLAY}
                  </a>
                  <a href={`mailto:${AGENCY_EMAIL}`} data-testid="button-contact-email"
                     className="flex-1 text-center rounded-[5px] bg-white px-4 py-3 font-bold text-blue-900">
                    {t("confirm.contact_email") || "Enviar e-mail"} {AGENCY_EMAIL}
                  </a>
                </div>
                <div className="space-y-1 text-sm">
                  <div className="flex items-center gap-2 text-blue-700">
                    <Mail className="h-3.5 w-3.5" />
                    <a href={`mailto:${AGENCY_EMAIL}`} className="underline" data-testid="link-agency-email">
                      {AGENCY_EMAIL}
                    </a>
                  </div>
                  <div className="flex items-center gap-2 text-blue-700">
                    <Phone className="h-3.5 w-3.5" />
                    <a href={whatsAppHref} target="_blank" rel="noreferrer" className="underline" data-testid="link-agency-phone">
                      {`WhatsApp ${AGENCY_WHATSAPP_DISPLAY}`}
                    </a>
                  </div>
                  <div className="flex items-center gap-2 text-blue-600 text-xs">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{t("confirm.registered") || "New Jersey, USA"}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>


          <Card className="bg-white border-gray-200 shadow-lg rounded-[5px] overflow-visible h-full no-print lg:col-span-2 xl:col-span-3" data-testid="card-upsell">
            <CardContent className="py-4 px-4 h-full space-y-4">
              <h2 className="text-lg font-bold text-gray-900">{t("confirm.upsell_title") || "Complete sua viagem"}</h2>
              <p className="text-sm text-gray-600">{t("confirm.upsell_sub") || "Aproveite e adicione serviços para o seu destino."}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  { key: "upsell_activities", label: "Atividades no destino", href: `/mia?contexto=atividades&destino=${encodeURIComponent(flight.destination || "")}` },
                  { key: "upsell_hotel", label: "Hotel", href: `/hoteis?destino=${encodeURIComponent(flight.destination || "")}` },
                  { key: "upsell_transfer", label: "Transfer do aeroporto", href: `/mia?contexto=transfer&destino=${encodeURIComponent(flight.destination || "")}` },
                  { key: "upsell_insurance", label: "Seguro viagem", href: "/insurance" },
                  { key: "upsell_car", label: "Aluguel de carro", href: `/mia?contexto=carro&destino=${encodeURIComponent(flight.destination || "")}` },
                ].map((item) => (
                  <button key={item.key} onClick={() => item.href.startsWith("/mia") ? openMia() : setLocation(item.href)} data-testid={`button-${item.key}`}
                    className="rounded-[5px] bg-white/10 border border-white/40 px-4 py-3 text-left hover:bg-white/20">
                    <span className="block text-base font-bold text-white">{t(`confirm.${item.key}`) || item.label}</span>
                    <span className="block text-sm text-blue-200 mt-1">{t("confirm.upsell_cta") || "Ver opções"}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="no-print lg:col-span-2 xl:col-span-3 space-y-3" data-testid="card-actions">
            {booking.referenceCode && (
              <Button
                onClick={() => setLocation(`/eticket/${booking.referenceCode}?email=${encodeURIComponent(booking.contactEmail || passengers[0]?.email || "")}`)}
                className="w-full h-16 gap-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xl font-bold rounded-[5px]"
                data-testid="button-view-ticket"
              >
                <Plane className="h-4 w-4" />
                {bookingState === "issued" ? (t("confirm.view_ticket") || "Ver meu bilhete") : L.view_booking}
              </Button>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Button onClick={openMia} variant="outline" className="w-full h-14 gap-2 rounded-[5px] bg-white/10 border border-white/40 text-white text-base font-semibold hover:bg-white/20" data-testid="button-mia-chat">
              <Mail className="h-5 w-5" />
              {t("confirm.mia_chat_button") || "Confirmar com a MIA"}
            </Button>
            <Button onClick={handlePrint} variant="outline" className="w-full h-14 gap-2 rounded-[5px] bg-white/10 border border-white/40 text-white text-base font-semibold hover:bg-white/20" data-testid="button-print">
              <Printer className="h-5 w-5" />
              {t("confirm.print") || "Print Confirmation"}
            </Button>
            <Button onClick={() => setLocation("/my-trips")} variant="outline" className="w-full h-14 gap-2 rounded-[5px] bg-white/10 border border-white/40 text-white text-base font-semibold hover:bg-white/20" data-testid="button-my-trips">
              <Briefcase className="h-5 w-5" />
              {t("confirm.my_trips") || "My Trips"}
            </Button>
            {(booking.status === "confirmed" || booking.status === "completed") && (
              <Button
                onClick={() => setLocation(`/recibo/${booking.referenceCode}?email=${encodeURIComponent(booking.contactEmail || passengers[0]?.email || "")}`)}
                variant="outline"
                className="w-full h-14 gap-2 rounded-[5px] bg-white/10 border border-white/40 text-white text-base font-semibold hover:bg-white/20"
                data-testid="button-view-receipt"
              >
                <Receipt className="h-4 w-4" />
                {t("confirm.view_receipt") || "View Receipt"}
              </Button>
            )}
            </div>
            <div className="text-center">
            <Button onClick={() => setLocation("/")} variant="ghost" className="gap-2 text-blue-200 hover:text-white rounded-[5px]" data-testid="button-back-home">
              <Home className="h-4 w-4" />
              {t("confirm.back_home") || "Back to Home"}
            </Button>
            </div>
          </div>

          <div className="print-doc hidden" data-testid="print-document">
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <img src="/logo-3d-2027.png" alt="Michel's Travel" style={{ height: 72, margin: "0 auto" }} />
              <h1 style={{ fontSize: 22, fontWeight: 700 }}>Michel&apos;s Travel — {headerTitle}</h1>
              <p style={{ fontSize: 13 }}>contato@michelstravel.com · WhatsApp (862) 350-1161</p>
              <p style={{ fontSize: 20, fontWeight: 700, letterSpacing: 2 }}>{booking.referenceCode || ""}</p>
            </div>
            <p><strong>{t("receipt.passenger") || "Passageiro(s)"}:</strong> {passengers.map((p: any) => `${p.givenName || ""} ${p.familyName || ""}`.trim()).join(", ")}</p>
            <p><strong>{t("confirm.flight_details") || "Voo"}:</strong> {flight.airline || ""} {flight.flightNumber || ""} · {flight.origin || ""} → {flight.destination || ""} · {flight.departureTime ? formatDateTime(flight.departureTime) : ""} → {flight.arrivalTime ? formatDateTime(flight.arrivalTime) : ""}</p>
            {pnr && <p><strong>{L.locator}:</strong> {pnr}</p>}
            {ticketNumbers.length > 0 && <p><strong>{L.ticket}:</strong> {ticketNumbers.join(", ")}</p>}
            {(checkedQty > 0 || carryQty > 0) && <p><strong>{L.baggage}:</strong> {[checkedQty > 0 ? `${checkedQty}× ${L.checked}` : null, carryQty > 0 ? `${carryQty}× ${L.carry}` : null].filter(Boolean).join(" · ")}</p>}
            <p><strong>{totalLabel}:</strong> {formatCurrency(booking.totalPrice, booking.currency || "USD")} · {statusLabel}</p>
            {fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no) && <p>{fareLine(conditions.refundBeforeDeparture, L.refund_ok, L.refund_no)}</p>}
            {fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no) && <p>{fareLine(conditions.changeBeforeDeparture, L.change_ok, L.change_no)}</p>}
            <p style={{ marginTop: 12 }}>{t("confirm.checkin_notice") || ""}</p>
            <p>{t("confirm.arrival_notice") || ""}</p>
            <p>{t("confirm.id_notice") || ""}</p>
            <p>{t("confirm.baggage_notice") || ""}</p>
            <p>{t("confirm.noshow_notice") || ""}</p>
            <p>{t("confirm.change_notice") || ""}</p>
          </div>

          <div className="text-center text-xs text-gray-400 pb-1 lg:col-span-2 xl:col-span-3">
            <p>{t("confirm.booking_date") || "Booking made on"}: {booking.createdAt ? formatDateTime(booking.createdAt as unknown as string) : "N/A"}</p>
          </div>
        </motion.div>
      </div>
    </>
  );
}
