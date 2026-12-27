import { useAdminStats, useAllBookings, useSiteSettings, useUpdateSettings } from "@/hooks/use-admin";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, 
  LineChart, Line, PieChart, Pie, Cell, ComposedChart, Area, AreaChart
} from 'recharts';
import { 
  Loader2, DollarSign, Users, Plane, TrendingUp, ShieldCheck, ToggleRight, 
  Save, LogOut, MessageSquare, AlertTriangle, CheckCircle2, XCircle, 
  Phone, Megaphone, Plus, Trash2, ExternalLink, Copy, Search, RefreshCw, 
  ChevronDown, ChevronUp, Calendar, MapPin, LayoutDashboard, Settings, 
  Activity, Eye, EyeOff, Download, Upload, Zap, Clock, AlertCircle,
  BookOpen, ShieldAlert, ToggleLeft, CheckCircle
} from "lucide-react";
import { VoiceEscalations } from "@/components/VoiceEscalations";
import { Kpi, KpiStrip, OwnerDot, SortSelect, StatePanel, TerminalSection } from "@/components/admin-terminal";
import { AdminCommandCenter } from "@/components/AdminCommandCenter";
import { SeniorCareDesk } from "@/components/SeniorCareDesk";
import { useI18n } from "@/lib/i18n";
import { AdminKnowledgeHub } from "@/components/AdminKnowledgeHub";
import { AdminCustomerInsights } from "@/components/AdminCustomerInsights";
import { AdStudio } from "@/components/AdStudio";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import React, { useState, useEffect, Fragment } from "react";
import { TestModeControl } from "@/components/TestModeControl";
import { CommissionControl } from "@/components/CommissionControl";
import { ProviderRegistryControl } from "@/components/ProviderRegistryControl";
import { FeaturedDealsManager } from "@/components/FeaturedDealsManager";
import { useLocation } from "wouter";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, 
  AlertDialogDescription, AlertDialogAction, AlertDialogCancel, AlertDialogFooter 
} from "@/components/ui/alert-dialog";

// ============================================================================
// AUXILIARY COMPONENTS
// ============================================================================

function AutoFitText({ children, className, minFontSize = 12, maxFontSize = 40, ...props }: any) {
  return (
    <div className={className} style={{ fontSize: `${maxFontSize}px` }} {...props}>
      {children}
    </div>
  );
}


function AdminLoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const qc = useQueryClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "include",
      });
      if (res.ok) {
        localStorage.setItem("mt-admin", "1");
        qc.invalidateQueries({ queryKey: ["/api/admin/check"] });
      } else if (res.status === 429) {
        setError("Muitas tentativas. Aguarde 15 minutos.");
      } else {
        setError("Senha incorreta");
      }
    } catch {
      setError("Erro de conexão");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-950 p-4">
      <Card className="w-full max-w-md glass-card border-indigo-500/20 rounded-[5px]">
        <CardContent className="p-12 text-center space-y-8">
           <div className="h-20 w-20 bg-indigo-500/20 rounded-[5px] border border-indigo-500/30 flex items-center justify-center mx-auto shadow-[0_0_40px_rgba(99,102,241,0.2)]">
             <ShieldAlert className="h-10 w-10 text-indigo-400" />
           </div>
           <div className="space-y-2">
             <h2 className="text-3xl font-black text-white font-display tracking-tight">Terminal da Agência</h2>
             <p className="text-slate-500 text-sm">Autenticação necessária para acessar este terminal.</p>
           </div>
           <form onSubmit={handleLogin} className="space-y-4">
             <Input
               type="password"
               value={password}
               onChange={(e) => setPassword(e.target.value)}
               placeholder="Senha"
               className="h-14 bg-white/5 border-white/10 rounded-[5px] text-white text-center"
               autoFocus
               disabled={loading}
             />
             {error && <p className="text-sm font-bold text-red-400">{error}</p>}
             <Button type="submit" disabled={loading || !password} className="w-full h-14 bg-indigo-600 hover:bg-indigo-500 text-white rounded-[5px] font-bold uppercase tracking-widest transition-all">
               {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Entrar"}
             </Button>
           </form>
        </CardContent>
      </Card>
    </div>
  );
}

function getStatusDotColor(status: string) {
  switch (status?.toLowerCase()) {
    case 'confirmed': return 'bg-emerald-400 text-emerald-400';
    case 'pending': return 'bg-amber-400 text-amber-400';
    case 'cancelled': return 'bg-rose-400 text-rose-400';
    default: return 'bg-gray-400';
  }
}

// ============================================================================
// MAIN DASHBOARD COMPONENT
// ============================================================================

export default function AdminDashboard() {
  const { data: stats, isLoading: statsLoading } = useAdminStats();
  const { data: bookings } = useAllBookings();
  const { t } = useI18n();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);
  const [bookingSort, setBookingSort] = useState("recent");
  const [chartRange, setChartRange] = useState<"7" | "30">("30");
  const [globalSearch, setGlobalSearch] = useState("");
  type AdminTab = "command" | "overview" | "bookings" | "settings" | "senior" | "crm" | "kb" | "ads";
  const [activeTab, setActiveTabState] = useState<AdminTab>(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    return (["command","overview","bookings","settings","senior","crm","kb","ads"].includes(tab || "")
      ? tab : "command") as AdminTab;
  });
  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url.toString());
  };

  const { data: adminCheck, isLoading: adminCheckLoading } = useQuery<{ isAdmin: boolean }>({
    queryKey: ["/api/admin/check"],
  });

  const syncMutation = useMutation({
    mutationFn: async (bookingId: number) => {
      const res = await apiRequest('POST', `/api/bookings/${bookingId}/sync`);
      return res.json();
    },
    onSuccess: (data, bookingId) => {
      qc.invalidateQueries({ queryKey: ['/api/admin/bookings'] });
      toast({
        title: "Sincronizado",
        description: data.synced ? `Reserva #${bookingId} sincronizada com sucesso` : (data.message || `Reserva #${bookingId} - sem alteracoes`),
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao sincronizar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (booking: any) => {
      const res = await apiRequest('POST', `/api/bookings/${booking.id}/cancel`, {
        referenceCode: booking.referenceCode, contactEmail: booking.contactEmail,
      });
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['/api/admin/bookings'] });
      qc.invalidateQueries({ queryKey: ['/api/admin/stats'] });
      toast({ title: data.success ? "Reserva cancelada" : "Nada a cancelar", description: data.message || "" });
    },
    onError: (error: Error) => toast({ title: "Erro ao cancelar", description: error.message, variant: "destructive" }),
  });

  const handleLogout = async () => {
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "include",
    });
    localStorage.removeItem("mt-admin");
    queryClient.invalidateQueries({ queryKey: ["/api/admin/check"] });
  };

  const openBookingsView = (options?: { status?: string; search?: string; bookingId?: string }) => {
    setActiveTab("bookings");
    setStatusFilter(options?.status ?? "all");
    setSearchQuery(options?.search ?? "");
    setExpandedBookingId(options?.bookingId ?? null);
  };

  const openSettingsView = () => {
    setActiveTab("settings");
  };

  if (adminCheckLoading) {
    return <div className="flex items-center justify-center min-h-screen bg-slate-950"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /></div>;
  }

  if (!adminCheck?.isAdmin) {
    return <AdminLoginForm />;
  }

  if (statsLoading) {
    return <div className="flex items-center justify-center min-h-screen bg-slate-950"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /></div>;
  }

  const filteredBookings = (bookings || [])
    .filter((booking: any) => {
      const q = searchQuery.toLowerCase();
      const route = `${booking.flightData?.origin || ""} ${booking.flightData?.destination || ""}`.toLowerCase();
      const matchesSearch = searchQuery === "" ||
        booking.contactEmail?.toLowerCase().includes(q) ||
        booking.referenceCode?.toLowerCase().includes(q) ||
        route.includes(q) ||
        String(booking.id).includes(searchQuery);
      const matchesStatus = statusFilter === "all" || booking.status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a: any, b: any) => {
      if (bookingSort === "value") return parseFloat(b.totalPrice || 0) - parseFloat(a.totalPrice || 0);
      if (bookingSort === "departure") return String(a.departureDate || "9999").localeCompare(String(b.departureDate || "9999"));
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  const bookingCounts = {
    all: (bookings || []).length,
    pending: (bookings || []).filter((b: any) => b.status === "pending").length,
    confirmed: (bookings || []).filter((b: any) => b.status === "confirmed").length,
    cancelled: (bookings || []).filter((b: any) => b.status === "cancelled").length,
  };

  const chartData = stats?.dailyRevenue?.map((d) => ({
    date: d.date,
    revenue: d.revenue,
    commission: d.commission,
    bookings: d.bookings,
  })) || [];
  const visibleChartData = chartData.slice(chartRange === "7" ? -7 : -30);

  const statusBreakdown = stats?.statusBreakdown || {};
  const topRoutes = stats?.topRoutes || [];
  
  const activeTitle =
    activeTab === "command"
      ? "Painel Concierge"
      : activeTab === "senior"
        ? "Monitoramento Sênior"
        : activeTab === "overview"
          ? "Inteligência Estratégica"
          : activeTab === "crm"
            ? "Clientes & CRM"
            : activeTab === "kb"
              ? "Treinamento (IA)"
              : activeTab === "bookings"
                ? "Jornadas"
              : activeTab === "ads"
                ? "Estúdio de Marketing"
                : "Ajustes da Agência";

  const sections: Array<{ id: AdminTab; label: string; icon: any; owner: "michel" | "ai"; count?: number }> = [
    { id: "command", label: "Painel Concierge", icon: ShieldCheck, owner: "michel" },
    { id: "senior", label: "Monitoramento Sênior", icon: Phone, owner: "ai" },
    { id: "overview", label: "Inteligência Estratégica", icon: TrendingUp, owner: "michel" },
    { id: "bookings", label: "Jornadas", icon: Plane, owner: "michel", count: bookingCounts.all },
    { id: "crm", label: "Clientes & CRM", icon: Users, owner: "michel" },
    { id: "kb", label: "Treinamento (IA)", icon: BookOpen, owner: "ai" },
    { id: "ads", label: "Estúdio de Marketing", icon: Megaphone, owner: "ai" },
    { id: "settings", label: "Ajustes da Agência", icon: Settings, owner: "michel" },
  ];
  const gq = globalSearch.trim().toLowerCase();
  const searchSections = gq ? sections.filter((x) => x.label.toLowerCase().includes(gq)) : [];
  const searchBookings = gq
    ? (bookings || []).filter((b: any) =>
        b.contactEmail?.toLowerCase().includes(gq) || b.referenceCode?.toLowerCase().includes(gq)).slice(0, 5)
    : [];

  return (
    <div className="mt-admin flex h-screen overflow-hidden bg-slate-950 font-sans">
      {/* Desktop sidebar — dense terminal rail */}
      <aside className="z-20 hidden w-60 shrink-0 flex-col border-r border-white/10 bg-slate-900/70 md:flex">
        <div className="border-b border-white/10 px-4 py-4">
          <h2 className="text-base font-black tracking-tight text-white">Michels Concierge</h2>
          <p className="mt-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Painel de controle
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <OwnerDot owner="michel" label="Michel · dono" />
            <OwnerDot owner="ai" label="Dot de IA · copiloto" />
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3" aria-label="Seções do painel">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveTab(sec.id)}
              aria-current={activeTab === sec.id ? "page" : undefined}
              className={`flex min-h-11 w-full items-center gap-2.5 rounded-[5px] border px-3 text-left text-[13px] font-semibold transition-colors ${
                activeTab === sec.id
                  ? "border-white/15 bg-white/10 text-white"
                  : "border-transparent text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
              style={activeTab === sec.id ? { boxShadow: "inset 3px 0 0 #FA5F52" } : undefined}
            >
              <sec.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{sec.label}</span>
              {typeof sec.count === "number" ? (
                <span className="rounded-[5px] bg-white/10 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-slate-200">{sec.count}</span>
              ) : null}
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${sec.owner === "ai" ? "" : "bg-emerald-400"}`} style={sec.owner === "ai" ? { backgroundColor: "#FA5F52" } : undefined} title={sec.owner === "ai" ? "Dot de IA" : "Michel"} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setLocation("/admin/live-chat")}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-[5px] border border-transparent px-3 text-left text-[13px] font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <MessageSquare className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className="flex-1 truncate">Espaço de Vendas</span>
          </button>
        </nav>
        <div className="border-t border-white/10 p-2">
          <button type="button" onClick={handleLogout} className="flex min-h-11 w-full items-center gap-2.5 rounded-[5px] px-3 text-[13px] font-semibold text-rose-300 hover:bg-rose-500/10">
            <LogOut className="h-[18px] w-[18px]" aria-hidden /> Encerrar sessão
          </button>
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center gap-2 border-b border-white/10 bg-slate-900/80 px-3 py-2 backdrop-blur-xl md:px-5">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-black tracking-tight text-white md:text-xl">{activeTitle}</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400">{t("admin.welcome")}<span className="hidden sm:inline"> · valores da fonte, sem estimativa inventada</span></p>
          </div>
          <div className="relative order-3 w-full sm:order-none sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Buscar seção, cliente, localizador…"
              aria-label="Pesquisa rápida do painel"
              className="min-h-10 w-full rounded-[5px] border border-white/10 bg-slate-950/70 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
            />
            {gq && (searchSections.length > 0 || searchBookings.length > 0) ? (
              <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-[5px] border border-white/15 bg-slate-900 shadow-2xl">
                {searchSections.map((sec) => (
                  <button key={sec.id} type="button" className="flex min-h-10 w-full items-center gap-2 px-3 text-left text-sm text-slate-200 hover:bg-white/10"
                    onClick={() => { setActiveTab(sec.id); setGlobalSearch(""); }}>
                    <sec.icon className="h-4 w-4" aria-hidden /> {sec.label}
                  </button>
                ))}
                {searchBookings.map((b: any) => (
                  <button key={b.id} type="button" className="flex min-h-10 w-full items-center gap-2 px-3 text-left text-sm text-slate-200 hover:bg-white/10"
                    onClick={() => { openBookingsView({ search: b.referenceCode || b.contactEmail, bookingId: b.id }); setGlobalSearch(""); }}>
                    <Plane className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">{b.contactEmail} {b.referenceCode ? `· #${b.referenceCode}` : ""}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {gq && searchSections.length === 0 && searchBookings.length === 0 ? (
              <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-[5px] border border-white/15 bg-slate-900 px-3 py-2 text-xs text-slate-400">
                Nada encontrado para “{globalSearch}”.
              </div>
            ) : null}
          </div>
          <Button
            data-testid="button-admin-live-chat"
            onClick={() => setLocation("/admin/live-chat")}
            className="min-h-10 gap-2 rounded-[5px] bg-slate-100 px-3 font-bold text-slate-950 hover:bg-white"
          >
            <MessageSquare className="h-[18px] w-[18px]" aria-hidden />
            <span className="hidden sm:inline">Espaço de Vendas</span><span className="sm:hidden">Vendas</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Encerrar sessão" className="min-h-10 min-w-10 rounded-[5px] text-slate-300 hover:bg-white/10 hover:text-white md:hidden">
            <LogOut className="h-5 w-5" aria-hidden />
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto p-3 pb-24 md:p-5 md:pb-8">
          <div className="mx-auto w-full max-w-[1920px] space-y-4">
            {/* Honest KPI strip — real stats only; unknown renders indisponível */}
            <KpiStrip>
              <Kpi label="Volume bruto (global)" testId="kpi-revenue"
                value={(stats as any)?.totalRevenue != null ? `$${Number((stats as any).totalRevenue).toLocaleString()}` : null}
                sub={(stats as any)?.finance ? `Confirmado $${Number((stats as any).finance.confirmed).toLocaleString()} · pendente $${Number((stats as any).finance.pending).toLocaleString()} · canceladas fora` : "fonte: reservas, canceladas fora"} />
              <Kpi label="Comissões acumuladas" testId="kpi-commission" tone="good"
                value={(stats as any)?.totalCommission != null ? `$${Number((stats as any).totalCommission).toLocaleString()}` : null}
                sub="liquidação: confirmar" />
              <Kpi label="Reservas (total)" testId="kpi-bookings"
                value={(stats as any)?.totalBookings ?? bookingCounts.all}
                sub={`${bookingCounts.pending} pendentes · ${bookingCounts.confirmed} confirmadas`} />
              <Kpi label="Buscas hoje" testId="kpi-searches" tone="coral"
                value={(stats as any)?.searchesToday ?? null}
                sub={(stats as any)?.recentSearches != null ? `Recentes: ${(stats as any).recentSearches}` : "recentes: indisponível"} />
            </KpiStrip>

            {activeTab === "command" && (
              <div className="animate-in fade-in duration-300">
                <AdminCommandCenter
                onOpenLiveDesk={(options) =>
                  setLocation(options?.sessionId ? `/admin/live-chat?session=${options.sessionId}` : "/admin/live-chat")
                }
                onOpenBookings={openBookingsView}
                onOpenSettings={openSettingsView}
              />
              </div>
            )}

            {activeTab === "senior" && (
              <div className="animate-in fade-in duration-300">
                <SeniorCareDesk />
              </div>
            )}

            {activeTab === "crm" && (
              <div className="animate-in fade-in duration-300">
                <AdminCustomerInsights />
              </div>
            )}

            {activeTab === "kb" && (
              <div className="animate-in fade-in duration-300">
                <AdminKnowledgeHub />
              </div>
            )}


            {activeTab === "ads" && (
              <div className="animate-in fade-in duration-300">
                <AdStudio />
              </div>
            )}

            {/* Vision Tab - Strategic Intelligence */}
            {activeTab === "overview" && (
              <div className="animate-in fade-in duration-300 space-y-8">
                {/* Stats Grid - Vision Pulse */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    { label: t("admin.total_revenue"), value: `$${((stats as any)?.totalRevenue ?? 0).toLocaleString()}`, today: `$${((stats as any)?.revenueToday ?? 0).toLocaleString()}`, icon: DollarSign, color: "emerald", accent: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20", glow: "bg-emerald-500/5", tid: "text-stat-revenue" },
                    { label: t("admin.commissions"), value: `$${((stats as any)?.totalCommission ?? 0).toLocaleString()}`, today: `7d: $${((stats as any)?.revenue7Days ?? 0).toLocaleString()}`, icon: TrendingUp, color: "indigo", accent: "text-indigo-400", bg: "bg-indigo-500/10", border: "border-indigo-500/20", glow: "bg-indigo-500/5", tid: "text-stat-commission" },
                    { label: t("admin.total_bookings"), value: (stats as any)?.totalBookings ?? 0, today: `7d: ${(stats as any)?.bookings7Days ?? 0}`, icon: Plane, color: "cyan", accent: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/20", glow: "bg-cyan-500/5", tid: "text-stat-bookings" },
                    { label: "Vazão de Buscas", value: (stats as any)?.searchesToday ?? 0, today: `Live: ${(stats as any)?.recentSearches ?? 0}`, icon: Search, color: "amber", accent: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20", glow: "bg-amber-500/5", tid: "text-stat-searches" }
                  ].map((stat) => (
                    <Card key={stat.label} className="glass-card border-white/5 shadow-2xl overflow-hidden group transition-all duration-500 hover:border-white/10">
                      <CardContent className="p-4 md:p-8 flex items-center justify-between gap-5 relative z-10">
                        <div className={`absolute top-0 right-0 w-24 h-24 ${stat.glow} blur-[40px] -mr-12 -mt-12 transition-opacity group-hover:opacity-100 opacity-50`} />
                        <div className="flex-1">
                          <p className="text-[10px] uppercase tracking-[0.25em] font-black text-slate-500 mb-4 group-hover:text-white transition-colors">{stat.label}</p>
                          <h3 className="text-4xl font-black text-white font-display tracking-tight leading-none" data-testid={stat.tid}>{stat.value}</h3>
                          <div className="mt-4 flex items-center gap-2">
                            <Badge className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md border ${stat.bg} ${stat.accent} ${stat.border}`}>
                              {stat.today.includes('$') ? 'LIVE' : 'METRIC'}
                            </Badge>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{stat.today}</span>
                          </div>
                        </div>
                        <div className={`h-12 md:h-14 w-14 rounded-2xl border ${stat.border} ${stat.bg} flex items-center justify-center ${stat.accent} shadow-2xl transition-all duration-500 group-hover:scale-110 group-hover:rotate-3`}>
                          <stat.icon className="h-7 w-7" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Revenue Chart - Midnight Performance */}
                  <Card className="lg:col-span-2 glass-card border-white/5 shadow-2xl overflow-hidden">
                    <CardHeader className="border-b border-white/5 pb-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <TrendingUp className="h-5 w-5 text-indigo-400" />
                          <CardTitle className="text-white font-display uppercase tracking-widest text-sm font-black">Performance de Receita & Comissões</CardTitle>
                        </div>
                        <div className="flex items-center gap-2 bg-slate-950/40 p-1 rounded-xl border border-white/5">
                           {(["7", "30"] as const).map((r) => (
                             <Button key={r} variant="ghost" size="sm" onClick={() => setChartRange(r)} aria-pressed={chartRange === r} className={`h-7 rounded-lg text-[10px] font-black uppercase tracking-widest ${chartRange === r ? "text-white bg-white/15" : "text-slate-400"}`}>{r}D</Button>
                           ))}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-10">
                      <div className="h-[350px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={visibleChartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 700}} tickFormatter={(str) => str.slice(5)} />
                            <YAxis axisLine={false} tickLine={false} tick={{fill: 'rgba(255,255,255,0.4)', fontSize: 10}} tickFormatter={(value) => `$${value}`} />
                            <Tooltip 
                              cursor={{fill: 'rgba(255,255,255,0.03)'}}
                              contentStyle={{borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15,23,42,0.95)', backdropFilter: 'blur(16px)', color: '#ffffff', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'}} 
                              itemStyle={{fontSize: '11px', fontWeight: 'bold'}}
                              labelStyle={{fontSize: '10px', color: '#94a3b8', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.1em'}}
                            />
                            <Bar dataKey="revenue" fill="url(#revenueGradient)" radius={[6, 6, 0, 0]} name="Receita" />
                            <Line type="monotone" dataKey="commission" stroke="#818cf8" strokeWidth={3} dot={{r: 4, fill: '#818cf8', strokeWidth: 2, stroke: '#1e293b'}} activeDot={{r: 6, stroke: '#818cf8', strokeWidth: 2, fill: '#ffffff'}} name="Comissão" />
                            <defs>
                              <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.1}/>
                              </linearGradient>
                            </defs>
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="space-y-8">
                    {/* Status Insights Card */}
                    <Card className="glass-card border-white/5 shadow-2xl overflow-hidden group">
                      <CardHeader className="pb-3 border-b border-white/5">
                        <CardTitle className="text-[10px] uppercase tracking-[0.25em] font-black text-slate-500 group-hover:text-cyan-400 transition-colors">Estado das Operações</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 pt-6">
                        {Object.entries(statusBreakdown).length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-6 opacity-30">
                            <Activity className="h-8 w-8 mb-2" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-center">Monitorando Pulse...</p>
                          </div>
                        ) : (
                          Object.entries(statusBreakdown).map(([status, count]) => (
                            <div key={status} className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/5 hover:border-indigo-500/20 transition-all group/stat">
                              <div className="flex items-center gap-3">
                                <div className={`h-2.5 w-2.5 rounded-full shadow-[0_0_8px_currentColor] transition-transform group-hover/stat:scale-125 ${getStatusDotColor(status)}`} />
                                <span className="text-[11px] text-slate-400 font-black uppercase tracking-widest">{status}</span>
                              </div>
                              <span className="text-sm font-black text-white" data-testid={`text-status-count-${status}`}>{count as number}</span>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>

                    {/* Hot Routes Card */}
                    <Card className="glass-card border-white/5 shadow-2xl overflow-hidden group">
                      <CardHeader className="pb-3 border-b border-white/5">
                        <CardTitle className="text-[10px] uppercase tracking-[0.25em] font-black text-slate-500 group-hover:text-indigo-400 transition-colors">Rotas de Elite</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 pt-6">
                        {topRoutes.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-6 opacity-30">
                            <Plane className="h-8 w-8 mb-2" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-center">Aguardando Decolagem...</p>
                          </div>
                        ) : (
                          topRoutes.slice(0, 5).map((route: any, i: number) => (
                            <div key={i} className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 border border-white/5 hover:border-indigo-500/20 transition-all">
                              <div className="flex items-center gap-3 min-w-0">
                                <MapPin className="h-4 w-4 text-slate-500 shrink-0" />
                                <span className="text-xs font-bold text-slate-300 truncate tracking-tight">{route.route}</span>
                              </div>
                              <div className="text-right shrink-0 flex flex-col">
                                <span className="text-xs font-black text-white">{route.count}x</span>
                                <span className="text-[9px] font-bold text-indigo-400/60 uppercase tracking-tighter">${parseFloat(route.revenue).toLocaleString()}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Recent Activity Feed - Elegant Glass Table */}
                <Card className="glass-card border-white/5 shadow-2xl overflow-hidden group">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-[50px] -mr-16 -mt-16 pointer-events-none" />
                  <CardHeader className="border-b border-white/5 p-8 flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-white font-display uppercase tracking-widest text-sm font-black">{t("admin.recent_bookings")}</CardTitle>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Transações de Alta Prioridade</p>
                    </div>
                    <Button variant="ghost" className="rounded-xl font-bold text-[10px] uppercase tracking-widest text-indigo-400 border border-indigo-500/20 hover:bg-indigo-500/10 px-5" onClick={() => setActiveTab("bookings")}>
                      Acessar arquivo global
                    </Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="space-y-0">
                      {bookings?.slice(0, 8).map((booking: any) => {
                        const flightOrigin = (booking.flightData as any)?.origin || '';
                        const flightDest = (booking.flightData as any)?.destination || '';
                        const routeLabel = flightOrigin && flightDest ? `${flightOrigin} → ${flightDest}` : 'Rota: confirmar';
                        return (
                          <div 
                            key={booking.id} 
                            className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6 border-b border-white/5 hover:bg-white/[0.02] transition-colors cursor-pointer" 
                            data-testid={`card-recent-booking-${booking.id}`}
                            onClick={() => openBookingsView({ bookingId: booking.id })}
                          >
                            <div className="flex items-center gap-5">
                              <div className="h-12 w-12 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-center text-slate-400 group-hover:text-indigo-400 transition-colors">
                                <Plane className="h-5 w-5" />
                              </div>
                              <div>
                                <p className="font-black text-sm text-white opacity-90">{booking.contactEmail}</p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{routeLabel}</span>
                                  {booking.referenceCode && (
                                    <>
                                      <span className="text-slate-700">•</span>
                                      <span className="text-[10px] font-black text-indigo-400/60 font-mono tracking-tight uppercase">#{booking.referenceCode}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-right flex flex-col items-end gap-2">
                              <p className="font-black text-base text-white font-display tracking-tight">${parseFloat(booking.totalPrice).toLocaleString()}</p>
                              <div className="flex gap-2">
                                <Badge className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-lg border ${
                                  booking.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.05)]' :
                                  booking.status === 'pending' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                                  'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                }`}>
                                  {booking.status}
                                </Badge>
                                {booking.ticketStatus && booking.ticketStatus !== 'pending' && (
                                  <Badge className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-lg border ${
                                    booking.ticketStatus === 'issued' ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' :
                                    booking.ticketStatus === 'schedule_changed' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' :
                                    'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  }`}>
                                    {booking.ticketStatus}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {!bookings?.length && <div className="py-20 text-center opacity-30 uppercase font-black tracking-widest text-[10px]">{t("admin.no_bookings")}</div>}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Bookings Tab - Advanced Journey Control */}
            {activeTab === "bookings" && (
              <div className="animate-in fade-in duration-300 space-y-8">
                <Card className="glass-card border-white/5 overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-[50px] -mr-16 -mt-16 pointer-events-none" />
                  <CardHeader className="p-4 md:p-8 border-b border-white/5">
                    <CardTitle className="text-xl font-bold text-white font-display tracking-tight">Gerenciamento de Reservas</CardTitle>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Arquivo Central de Operações</p>
                  </CardHeader>
                  <CardContent className="p-4 md:p-8 space-y-8">
                    <div className="flex flex-col lg:flex-row gap-6">
                      <div className="relative flex-1 group">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-slate-500 group-focus-within:text-indigo-400 transition-colors" />
                        <Input
                          data-testid="input-booking-search"
                          placeholder="Localizar por ID, Email ou Localizador..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="h-12 md:h-14 pl-14 bg-slate-950/40 border-white/5 text-white font-medium rounded-2xl focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/10 transition-all placeholder:text-slate-600"
                        />
                      </div>
                      <div className="flex items-center gap-3 bg-slate-950/40 p-1.5 rounded-[20px] border border-white/5">
                        {[
                          { id: "all", label: `Global ${bookingCounts.all}` },
                          { id: "pending", label: `Pendente ${bookingCounts.pending}` },
                          { id: "confirmed", label: `Sucesso ${bookingCounts.confirmed}` },
                          { id: "cancelled", label: `Retido ${bookingCounts.cancelled}` }
                        ].map((s) => (
                          <Button
                            key={s.id}
                            variant="ghost"
                            size="sm"
                            onClick={() => setStatusFilter(s.id)}
                            className={`h-11 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                              statusFilter === s.id 
                                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" 
                                : "text-slate-500 hover:text-slate-300 hover:bg-white/5"
                            }`}
                          >
                            {s.label}
                          </Button>
                        ))}
                      </div>
                      <SortSelect value={bookingSort} onChange={setBookingSort} options={[
                        { value: "recent", label: "Mais recentes" },
                        { value: "value", label: "Maior valor" },
                        { value: "departure", label: "Data de ida" },
                      ]} />
                    </div>
                    <p className="text-xs font-semibold text-slate-400">{filteredBookings.length} jornada(s) no filtro atual · responsável não vem da fonte: confirmar</p>

                    <div className="overflow-x-auto rounded-[5px] border border-white/10 bg-slate-950/20">
                      <Table>
                        <TableHeader className="bg-slate-950/40 border-b border-white/5">
                          <TableRow className="border-0 hover:bg-transparent">
                            <TableHead className="w-[80px] text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500 px-8">REF ID</TableHead>
                            <TableHead className="text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500">Cliente</TableHead>
                            <TableHead className="text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500">Rota Estratégica</TableHead>
                            <TableHead className="text-right text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500">Investment</TableHead>
                            <TableHead className="text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500 text-center">Status</TableHead>
                            <TableHead className="text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500 text-center">Responsável</TableHead>
                            <TableHead className="w-[120px] text-[10px] h-12 md:h-14 uppercase tracking-widest font-black text-slate-500 text-right px-8">Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredBookings.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center py-16">
                                <Activity className="h-10 w-10 text-slate-800 mx-auto mb-4" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-600">Nenhuma jornada detectada</p>
                              </TableCell>
                            </TableRow>
                          ) : (
                            filteredBookings.map((booking: any) => {
                              const flightOrigin = (booking.flightData as any)?.origin || '';
                              const flightDest = (booking.flightData as any)?.destination || '';
                              const routeLabel = flightOrigin && flightDest ? `${flightOrigin} → ${flightDest}` : '-';
                              const isExpanded = expandedBookingId === booking.id;

                              return (
                                <Fragment key={booking.id}>
                                  <TableRow 
                                    className={`border-b border-white/5 hover:bg-white/[0.02] transition-colors cursor-pointer group/row ${isExpanded ? "bg-indigo-500/[0.03]" : ""}`} 
                                    onClick={() => setExpandedBookingId(isExpanded ? null : booking.id)}
                                  >
                                    <TableCell className="px-3 md:px-8 font-mono text-[10px] font-black text-slate-500 uppercase tracking-tighter">#{booking.id}</TableCell>
                                    <TableCell>
                                      <div>
                                        <p className="text-sm font-bold text-white opacity-90">{booking.contactEmail}</p>
                                        <p className="text-[10px] font-medium text-slate-500 mt-0.5">{booking.contactPhone || "telefone: confirmar"}</p>
                                      </div>
                                    </TableCell>
                                    <TableCell>
                                      <div className="flex items-center gap-2">
                                        <Plane className="h-3.5 w-3.5 text-indigo-400/60" />
                                        <span className="text-xs font-bold text-slate-300">{routeLabel}</span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <p className="text-sm font-black text-white font-display tracking-tight">${parseFloat(booking.totalPrice).toLocaleString()}</p>
                                      <p className="text-[9px] font-bold text-indigo-400/40 uppercase tracking-widest mt-0.5">Fee: ${booking.commissionAmount || '0.00'}</p>
                                    </TableCell>
                                    <TableCell className="text-center">
                                       <div className="flex flex-col items-center gap-1.5">
                                          <Badge className={`text-[9px] font-black uppercase tracking-[0.15em] px-2.5 py-0.5 rounded-lg border ${
                                            booking.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.05)]' :
                                            booking.status === 'pending' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                                            'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                          }`}>
                                            {booking.status}
                                          </Badge>
                                          <span className="text-[8px] font-black text-slate-600 uppercase tracking-widest">
                                            TK: {booking.ticketStatus || 'pending'}
                                          </span>
                                       </div>
                                    </TableCell>
                                    <TableCell className="text-center"><OwnerDot owner="confirmar" label="confirmar" /></TableCell>
                                    <TableCell className="text-right px-4 md:px-8">
                                      <div className="flex items-center justify-end gap-2">
                                        {(booking.duffelOrderId || (booking.flightData as any)?.duffelOrderId) ? (
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          title="Sincronizar com a Duffel"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            syncMutation.mutate(booking.id);
                                          }}
                                          className="h-9 w-9 rounded-xl border border-white/5 hover:bg-indigo-500/10 hover:text-indigo-400 transition-all"
                                        >
                                          <RefreshCw className={`h-4 w-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
                                        </Button>
                                        ) : (
                                        <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[8px] font-black uppercase tracking-widest text-amber-300">Aguardando pagamento</span>
                                        )}
                                        <div className={`h-9 w-9 rounded-xl border border-white/5 flex items-center justify-center transition-all ${isExpanded ? "bg-indigo-500/20 text-indigo-400" : "text-slate-500 group-hover/row:text-slate-300 grow-hover/row:border-white/20"}`}>
                                           {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                  {isExpanded && (
                                    <TableRow key={`${booking.id}-details`} className="bg-indigo-950/10 hover:bg-indigo-950/10 border-b border-white/5">
                                      <TableCell colSpan={7} className="p-4 md:p-6">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 animate-in slide-in-from-top-2 duration-500">
                                          <div className="space-y-4">
                                            <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.25em] flex items-center gap-2">
                                              <MapPin className="h-3.5 w-3.5" /> Itinerário
                                            </h4>
                                            <div className="space-y-2 p-5 rounded-2xl bg-white/5 border border-white/5">
                                              <p className="text-xs text-slate-400 font-medium">Companhia: <span className="text-white font-bold">{(booking.flightData as any)?.airline || 'confirmar'}</span></p>
                                              <p className="text-xs text-slate-400 font-medium">Equipamento/Voo: <span className="text-white font-bold">{(booking.flightData as any)?.flightNumber || 'confirmar'}</span></p>
                                              <p className="text-xs text-slate-400 font-medium">Rota: <span className="text-white font-bold">{routeLabel}</span></p>
                                            </div>
                                          </div>
                                          <div className="space-y-4">
                                            <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.25em] flex items-center gap-2">
                                              <Calendar className="h-3.5 w-3.5" /> Referenciamento Global
                                            </h4>
                                            <div className="space-y-2 p-5 rounded-2xl bg-white/5 border border-white/5">
                                              <p className="text-xs text-slate-400 font-medium">Locator: <span className="text-indigo-400 font-mono font-bold tracking-tight uppercase">#{booking.referenceCode || '---'}</span></p>
                                              <p className="text-[10px] text-slate-500 font-mono break-all leading-tight opacity-40">Duffel-X: {booking.duffelOrderId || 'indisponível'}</p>
                                              {booking.ticketNumber && <p className="text-xs text-slate-400 font-medium">ETKT/DOC: <span className="text-white font-mono">{booking.ticketNumber}</span></p>}
                                              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-widest mt-2">{booking.createdAt && format(parseISO(booking.createdAt), 'PPPP')}</p>
                                            </div>
                                          </div>
                                          <div className="space-y-4">
                                            <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.25em] flex items-center gap-2">
                                              <Users className="h-3.5 w-3.5" /> Manifesto de Passageiros
                                            </h4>
                                            <div className="space-y-3">
                                              {Array.isArray(booking.passengerDetails) ? (
                                                (booking.passengerDetails as any[]).map((p: any, idx: number) => (
                                                  <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5">
                                                     <div className="h-7 w-7 rounded-lg bg-indigo-500/10 flex items-center justify-center text-[10px] font-black text-indigo-400 uppercase">
                                                       {p.type?.[0]}
                                                     </div>
                                                     <p className="text-xs font-black text-white opacity-80 uppercase tracking-tight">
                                                       {p.firstName || p.given_name || ''} {p.lastName || p.family_name || ''}
                                                     </p>
                                                  </div>
                                                ))
                                              ) : (
                                                <p className="text-[10px] text-slate-600 font-black uppercase tracking-widest text-center py-4 italic">Sem manifesto digital</p>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
                                          <span className="text-xs font-semibold text-slate-300">
                                            {(booking.duffelOrderId || (booking.flightData as any)?.duffelOrderId)
                                              ? "Ordem Duffel ligada — sincronize para atualizar emissão."
                                              : "Sem ordem Duffel: aguardando pagamento/emissão. Nada foi cobrado por esta reserva no painel."}
                                          </span>
                                          {booking.status !== 'cancelled' && (
                                            <Button size="sm" variant="destructive" className="ml-auto min-h-10 rounded-[5px] font-black uppercase tracking-widest"
                                              disabled={cancelMutation.isPending}
                                              onClick={(e) => { e.stopPropagation(); if (window.confirm(`Cancelar a reserva ${booking.referenceCode || booking.id}?`)) cancelMutation.mutate(booking); }}>
                                              Cancelar reserva
                                            </Button>
                                          )}
                                        </div>
                                      </TableCell>
                                    </TableRow>
                                  )}
                                  </Fragment>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === "settings" && (
              <div className="animate-in fade-in duration-300 space-y-4">
                <TerminalSection title="Ambiente e controles críticos" subtitle="Alternância de ambiente, comissão, ofertas e escaladas — fechamento e cobrança sempre com Michel." owner="michel">
                  <div className="space-y-4">
                    <TestModeControl />
                    <CommissionControl />
                    <ProviderRegistryControl />
                  </div>
                </TerminalSection>
                <FeaturedDealsManager />
                <VoiceEscalations />
              </div>
            )}

          </div>
        </div>

        {/* Mobile navigation — every section reachable at 390px, incl. Ajustes */}
        <nav aria-label="Seções do painel (celular)" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-slate-900/95 backdrop-blur-xl md:hidden">
          <div className="grid grid-cols-9">
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveTab(sec.id)}
                aria-current={activeTab === sec.id ? "page" : undefined}
                className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9px] font-bold leading-tight ${
                  activeTab === sec.id ? "text-white" : "text-slate-400"
                }`}
                style={activeTab === sec.id ? { boxShadow: "inset 0 3px 0 #FA5F52" } : undefined}
              >
                <sec.icon className="h-5 w-5" aria-hidden />
                <span className="max-w-full truncate">{sec.label.replace("Inteligência Estratégica", "Dados").replace("Monitoramento Sênior", "Sênior").replace("Painel Concierge", "Painel").replace("Clientes & CRM", "CRM").replace("Treinamento (IA)", "IA").replace("Estúdio de Marketing", "Ads").replace("Ajustes da Agência", "Ajustes")}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLocation("/admin/live-chat")}
              className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9px] font-bold leading-tight text-slate-200"
            >
              <MessageSquare className="h-5 w-5" aria-hidden />
              <span>Vendas</span>
            </button>
          </div>
        </nav>
      </main>
    </div>
  );
}
