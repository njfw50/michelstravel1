import { Switch, Route } from "wouter";
import { Component, type ReactNode } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/Layout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LanguageSelector } from "@/components/LanguageSelector";
import { CookieConsent } from "@/components/CookieConsent";
import { useI18n } from "@/lib/i18n";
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

import Home from "@/pages/Home";
import EasyBooking from "@/pages/EasyBooking";
import SeniorTerminal from "@/pages/SeniorTerminal";
import SearchResults from "@/pages/SearchResults";
import Booking from "@/pages/Booking";
import AdminDashboard from "@/pages/AdminDashboard";
import BlogList from "@/pages/BlogList";
import BlogPost from "@/pages/BlogPost";
import Packages from "@/pages/Packages";
import Destinos from "@/pages/Destinos";
import Cruzeiros from "@/pages/Cruzeiros";
import Universal from "@/pages/Universal";
import Security from "@/pages/Security";
import About from "@/pages/About";
import IronboundNewark from "@/pages/IronboundNewark";
import BrazilFlightsNewark from "@/pages/BrazilFlightsNewark";

import AdminApp from "@/pages/AdminApp";
import TravelExplorer from "@/pages/TravelExplorer";

import CheckoutSuccess from "@/pages/CheckoutSuccess";
import CheckoutCancel from "@/pages/CheckoutCancel";
import MyTrips from "@/pages/MyTrips";
import ETicket from "@/pages/ETicket";
import Profile from "@/pages/Profile";
import AdminLiveChat from "@/pages/AdminLiveChat";
import LiveSessionClient from "@/pages/LiveSessionClient";
import Messenger from "@/pages/Messenger";
import HelpCenter from "@/pages/HelpCenter";
import TermsOfService from "@/pages/TermsOfService";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import Insurance from "@/pages/Insurance";
import Toolbox from "@/pages/Toolbox";
import VisaSupport from "@/pages/VisaSupport";
import VipServices from "@/pages/VipServices";
import Assistance from "@/pages/Assistance";

function TestModeBanner() {
  const { t } = useI18n();
  const { data: adminCheck } = useQuery<{ isAdmin: boolean }>({
    queryKey: ["/api/admin/check"],
  });
  const { data } = useQuery<{ testMode: boolean; activeTokenIsTest: boolean; hasLiveToken: boolean; hasTestToken: boolean }>({
    queryKey: ['/api/test-mode'],
    refetchInterval: 30000,
    enabled: !!adminCheck?.isAdmin,
  });

  if (!adminCheck?.isAdmin || !data?.testMode) return null;

  return (
    <div
      data-testid="banner-test-mode"
      className="relative z-[100] flex items-center justify-center gap-2 bg-amber-500/90 px-4 py-1.5 text-xs font-bold text-black backdrop-blur-sm"
    >
      <ShieldCheck className="h-3.5 w-3.5" />
      <span>{t("admin.test_mode_banner")}</span>
    </div>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/admin/live-chat" component={AdminLiveChat} />
      <Route path="/admin-app" component={AdminApp} />

      <Route path="/" component={() => <Layout><Home /></Layout>} />
      <Route path="/easy" component={() => <Layout><EasyBooking /></Layout>} />
      <Route path="/senior" component={SeniorTerminal} />
      <Route path="/search" component={() => <Layout><SearchResults /></Layout>} />
      <Route path="/book/:id" component={() => <Layout><Booking /></Layout>} />
      
      <Route path="/about" component={() => <Layout><About /></Layout>} />
      <Route path="/agencia-de-viagens-ironbound-newark" component={() => <Layout><IronboundNewark /></Layout>} />
      <Route path="/passagens-para-o-brasil-saindo-de-newark" component={() => <Layout><BrazilFlightsNewark /></Layout>} />

      <Route path="/blog" component={() => <Layout><BlogList /></Layout>} />
      <Route path="/blog/:slug" component={() => <Layout><BlogPost /></Layout>} />
      <Route path="/pacotes" component={() => <Layout><Packages /></Layout>} />
      <Route path="/universal" component={() => <Layout><Universal /></Layout>} />
      <Route path="/cruzeiros" component={() => <Layout><Cruzeiros /></Layout>} />
      <Route path="/destinos" component={() => <Layout><Destinos /></Layout>} />
      <Route path="/seguranca" component={() => <Layout><Security /></Layout>} />
      
      <Route path="/my-trips" component={() => <Layout><MyTrips /></Layout>} />
      <Route path="/eticket/:reference" component={ETicket} />
      <Route path="/help" component={() => <Layout><HelpCenter /></Layout>} />
      <Route path="/terms" component={() => <Layout><TermsOfService /></Layout>} />
      <Route path="/privacy" component={() => <Layout><PrivacyPolicy /></Layout>} />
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
  return (
    <>
      <Toaster />
      <LanguageSelector />
      <Router />
      {/* Rodada 11 (1º/dez/2026): Chatbot (Mia) removido — arquivos
          Chatbot.tsx, lib/chatbot.ts e ConciergePromo.tsx apagados,
          seção chatbot.* retirada dos locales. Nada da Mia resta na
          interface pública nem no admin. */}
      <SafeWrapper><CookieConsent /></SafeWrapper>
    </>
  );
}

export default App;
