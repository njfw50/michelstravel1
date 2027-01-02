import { Switch, Route, useLocation } from "wouter";
import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/Layout";
import { MiaDock } from "@/components/MiaDock";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LanguageSelector } from "@/components/LanguageSelector";
import { CookieConsent } from "@/components/CookieConsent";
const Mia = lazy(() => import("@/pages/Mia"));
import { loadAdminTranslations, useI18n } from "@/lib/i18n";
import { useLanguageIntegrity } from "./lib/language-integrity";
import { ShieldCheck } from "lucide-react";
import { HelmetProvider } from "react-helmet-async";
import NotFound from "@/pages/not-found";

class SafeWrapper extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error) { console.error("Component error (isolated):", error.message); }
  render() { return this.state.hasError ? null : this.props.children; }
}

/* Perf hotspot (01/jan/2027): só Home (base / e /voos) no bundle inicial;
   demais páginas em chunks lazy — cada página baixa só o seu código. */
import Home from "@/pages/Home";
const EasyBooking = lazy(() => import("@/pages/EasyBooking"));
const SeniorTerminal = lazy(() => import("@/pages/SeniorTerminal"));
const SeniorAssistance = lazy(() => import("@/pages/SeniorAssistance"));
const SearchResults = lazy(() => import("@/pages/SearchResults"));
const Booking = lazy(() => import("@/pages/Booking"));
const BlogList = lazy(() => import("@/pages/BlogList"));
const BlogPost = lazy(() => import("@/pages/BlogPost"));
const Packages = lazy(() => import("@/pages/Packages"));
const Hotels = lazy(() => import("@/pages/Hotels"));
const Experiencias = lazy(() => import("@/pages/Experiencias"));
const Universal = lazy(() => import("@/pages/Universal"));
const Cruzeiros = lazy(() => import("@/pages/Cruzeiros"));
const Destinos = lazy(() => import("@/pages/Destinos"));
const Security = lazy(() => import("@/pages/Security"));
const About = lazy(() => import("@/pages/About"));
const IronboundNewark = lazy(() => import("@/pages/IronboundNewark"));
const BrazilFlightsNewark = lazy(() => import("@/pages/BrazilFlightsNewark"));

const TravelExplorer = lazy(() => import("@/pages/TravelExplorer"));

const CheckoutSuccess = lazy(() => import("@/pages/CheckoutSuccess"));
const CheckoutCancel = lazy(() => import("@/pages/CheckoutCancel"));
const MyTrips = lazy(() => import("@/pages/MyTrips"));
const ETicket = lazy(() => import("@/pages/ETicket"));
const Receipt = lazy(() => import("@/pages/Receipt"));
const Profile = lazy(() => import("@/pages/Profile"));
const LiveSessionClient = lazy(() => import("@/pages/LiveSessionClient"));
const Messenger = lazy(() => import("@/pages/Messenger"));
const HelpCenter = lazy(() => import("@/pages/HelpCenter"));
const TermsOfService = lazy(() => import("@/pages/TermsOfService"));
const PrivacyPolicy = lazy(() => import("@/pages/PrivacyPolicy"));
const Insurance = lazy(() => import("@/pages/Insurance"));
const Toolbox = lazy(() => import("@/pages/Toolbox"));
const VisaSupport = lazy(() => import("@/pages/VisaSupport"));
const VipServices = lazy(() => import("@/pages/VipServices"));
const Assistance = lazy(() => import("@/pages/Assistance"));

// Painel encapsulado (20/dez/2026): código admin em chunk separado,
// sem link na UI pública — acesso só pelo caminho direto do presidente.
const AdminDashboard = lazy(() => import("@/pages/AdminDashboard"));
const AdminLiveChat = lazy(() => import("@/pages/AdminLiveChat"));
const AdminApp = lazy(() => import("@/pages/AdminApp"));

function AdminRoute({ component: Page }: { component: React.ComponentType }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadAdminTranslations().finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  if (!ready) return null;
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  );
}

/* Banner modo teste (Marcos #1, 30/dez/2026): texto completo, fixo no
   topo de TODA tela de voo (busca, resultados, checkout, confirmação).
   Só voos — hotel/pacote/experiências fora. Em produção some. */
function TestModeBanner() {
  const { t } = useI18n();
  const { data } = useQuery<{ testMode: boolean }>({
    queryKey: ['/api/test-mode'],
    refetchInterval: 30000,
  });

  if (!data?.testMode) return null;

  return (
    <div
      data-testid="banner-test-mode"
      role="status"
      className="sticky top-[58px] z-30 flex items-center justify-center gap-2 bg-amber-500 py-2.5 pl-4 pr-[104px] md:pr-[124px] text-center text-sm font-bold leading-snug text-black shadow-[0_10px_30px_rgba(0,0,0,0.35)] md:mt-[18px] md:top-[78px]"
    >
      <ShieldCheck className="h-5 w-5 shrink-0" />
      <span>{t("site.test_mode_banner")}</span>
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center text-sm text-white/70">Carregando…</div>}>
    <Switch>
      <Route path="/admin" component={() => <AdminRoute component={AdminDashboard} />} />
      <Route path="/admin/live-chat" component={() => <AdminRoute component={AdminLiveChat} />} />
      <Route path="/admin-app" component={() => <AdminRoute component={AdminApp} />} />

      <Route path="/" component={() => <Layout><Home /></Layout>} />
      <Route path="/voos" component={() => <Layout><Home /></Layout>} />
      <Route path="/easy" component={() => <Layout><EasyBooking /></Layout>} />
      <Route path="/senior" component={SeniorTerminal} />
      <Route path="/senior-assistance" component={SeniorAssistance} />
      <Route path="/mia" component={() => <Layout><Mia /></Layout>} />
      <Route path="/search" component={() => <Layout><SearchResults /></Layout>} />
      <Route path="/book/:id" component={() => <Layout><Booking /></Layout>} />
      
      <Route path="/about" component={() => <Layout><About /></Layout>} />
      <Route path="/agencia-de-viagens-ironbound-newark" component={() => <Layout><IronboundNewark /></Layout>} />
      <Route path="/passagens-para-o-brasil-saindo-de-newark" component={() => <Layout><BrazilFlightsNewark /></Layout>} />

      <Route path="/blog" component={() => <Layout><BlogList /></Layout>} />
      <Route path="/blog/:slug" component={() => <Layout><BlogPost /></Layout>} />
      <Route path="/pacotes" component={() => <Layout><Packages /></Layout>} />
      <Route path="/hoteis" component={() => <Layout><Hotels /></Layout>} />
      <Route path="/experiencias" component={() => <Layout><Experiencias /></Layout>} />
      <Route path="/universal" component={() => <Layout><Universal /></Layout>} />
      <Route path="/cruzeiros" component={() => <Layout><Cruzeiros /></Layout>} />
      <Route path="/destinos" component={() => <Layout><Destinos /></Layout>} />
      <Route path="/seguranca" component={() => <Layout><Security /></Layout>} />
      
      <Route path="/my-trips" component={() => <Layout><MyTrips /></Layout>} />
      <Route path="/eticket/:reference" component={ETicket} />
      <Route path="/recibo/:reference" component={Receipt} />
      <Route path="/help" component={() => <Layout><HelpCenter /></Layout>} />
      <Route path="/terms" component={() => <Layout><TermsOfService /></Layout>} />
      <Route path="/privacy" component={() => <Layout><PrivacyPolicy /></Layout>} />
      {/* Auditoria 12/dez/2026: links em português /termos e
          /privacidade davam 404 — alias p/ as mesmas páginas. */}
      <Route path="/termos" component={() => <Layout><TermsOfService /></Layout>} />
      <Route path="/privacidade" component={() => <Layout><PrivacyPolicy /></Layout>} />
      <Route path="/messages" component={() => <Layout><Messenger /></Layout>} />
      <Route path="/profile" component={() => <Layout><Profile /></Layout>} />
      
      <Route path="/live/:sessionId" component={LiveSessionClient} />
      <Route path="/travel-guide" component={() => <Layout><TravelExplorer /></Layout>} />
      <Route path="/insurance" component={() => <Layout><Insurance /></Layout>} />
      <Route path="/toolbox" component={() => <Layout><Toolbox /></Layout>} />
      <Route path="/visa-support" component={() => <Layout><VisaSupport /></Layout>} />
      <Route path="/vip-services" component={() => <Layout><VipServices /></Layout>} />
      <Route path="/assistance" component={() => <Layout><Assistance /></Layout>} />
      <Route path="/checkout/success" component={CheckoutSuccess} />
      <Route path="/checkout/cancel" component={CheckoutCancel} />


      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <MainApp />
          </TooltipProvider>
        </QueryClientProvider>
      </HelmetProvider>
    </ErrorBoundary>
  );
}

function MainApp() {
  useLanguageIntegrity(); // Ativa a prevenção linguística global
  const [location] = useLocation();
  const isAdmin = location.startsWith("/admin");
  /* Só as telas do Layout têm a barra inferior do celular —
     fora delas a âncora MIA do topo continua também no celular.
     Nas telas do Layout a barra inferior já traz a MIA no
     centro: pílula do topo + faixa reservada duplicavam e
     deixavam espaço vago (foto do presidente, 21/dez/2026
     09:54, Destinos) — no celular saem as duas e o conteúdo
     sobe; no computador nada muda. */
  const comBarraInferior =
    ["/", "/easy", "/mia", "/search", "/about",
     "/agencia-de-viagens-ironbound-newark",
     "/passagens-para-o-brasil-saindo-de-newark",
     "/blog", "/pacotes", "/hoteis", "/experiencias", "/universal", "/cruzeiros",
     "/destinos", "/seguranca", "/my-trips", "/help", "/terms",
     "/privacy", "/termos", "/privacidade", "/messages", "/profile",
     "/travel-guide", "/insurance", "/toolbox", "/visa-support",
     "/vip-services", "/assistance"].includes(location) ||
    location.startsWith("/book/") || location.startsWith("/blog/");
  const miaDuplicadaNoCelular = !isAdmin && comBarraInferior;
  /* Telas de voo p/ o banner de teste (Marcos #1): busca (home/voos/easy),
     resultados, checkout e tela final. Hotel/pacote fora. */
  const telaDeVoo =
    ["/", "/voos", "/easy", "/search", "/checkout/success", "/checkout/cancel"].includes(location) ||
    location.startsWith("/book/");

  /* Página nova sempre abre no topo (defeito teste visual
     21/dez/2026: passos da jornada abriam no meio da rolagem).
     Âncora (#secao) é a única exceção — ela manda no destino. */
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [location]);

  return (
    <>
      <Toaster />
      <LanguageSelector />
      {/* MIA no mesmo lugar em TODAS as telas do cliente (defeito
          21/dez/2026: botão sumia no e-ticket, que vive fora do
          Layout) — montada uma vez aqui, no App; só o painel
          admin encapsulado fica fora. A faixa de 60px abaixo do
          cabeçalho é reservada pra âncora: ela nunca cobre
          conteúdo (progresso da busca, botões do bilhete). No
          celular, nas telas com barra inferior, âncora e faixa
          saem juntas (MIA fica na barra) e o conteúdo sobe. */}
      {!isAdmin && <MiaDock anchorOnMobile={!miaDuplicadaNoCelular} />}
      <div className={isAdmin ? undefined : miaDuplicadaNoCelular
        ? "bg-[#04122e] pt-0 md:pt-[60px] print:bg-white print:pt-0"
        : "bg-[#04122e] pt-[60px] print:bg-white print:pt-0"}>
        {telaDeVoo && <TestModeBanner />}
        <Router />
      </div>
      {/* 2026-12-11 23:09 EST, ordem do presidente: MIA restaurada como
          página separada (/mia), sem balão saltando na tela principal. */}
      <SafeWrapper><CookieConsent /></SafeWrapper>
    </>
  );
}

export default App;
