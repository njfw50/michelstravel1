/**
 * Meu Perfil — perfil de usuário complexo (ordem presidente 20/dez/2026,
 * screenshot do celular: perfil simples demais).
 *
 * Seções em cartões (sênior/flashcard: uma pergunta por cartão onde
 * couber): visão geral, dados pessoais, documentos por país emissor
 * (regra vigente — pacote acompanha o emissor), viajantes salvos,
 * preferências, fidelidade, pagamentos mascarados, Minhas Reservas,
 * alertas de preço, notificações/consentimentos, segurança, privacidade
 * e ajuda com a MIA. Royal sem branco, border-radius 5px, PT/EN/ES,
 * white-label (sem fornecedor/PNR), sem porta administrativa.
 * Textos e design revisados pela equipe antes de publicar.
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { JourneyHeader } from "@/components/JourneyHeader";
import { LocalizedDateInput } from "@/components/LocalizedDateInput";
import { openMia } from "@/components/MiaDock";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { SEO } from "@/components/SEO";
import { openLoginDialog } from "@/lib/auth-utils";
import { AGENCY_WHATSAPP_NUMBER } from "@/lib/contact";
import { getDocumentTypeOptions, resolveDocumentTypeForCountry } from "@shared/documentTypes";
import {
  User, Mail, Phone, Plane, Calendar, Save, Loader2, Shield, CheckCircle,
  FileText, Users, SlidersHorizontal, Award, CreditCard, Briefcase, Bell,
  Lock, Eye, Sparkles, Plus, Trash2, Download, LayoutGrid, MessageCircle,
} from "lucide-react";

const COUNTRIES = [
  { code: "BR", name: "Brasil" }, { code: "US", name: "United States" }, { code: "PT", name: "Portugal" },
  { code: "AR", name: "Argentina" }, { code: "MX", name: "Mexico" }, { code: "CO", name: "Colombia" },
  { code: "CL", name: "Chile" }, { code: "PE", name: "Peru" }, { code: "ES", name: "Spain" },
  { code: "FR", name: "France" }, { code: "DE", name: "Germany" }, { code: "IT", name: "Italy" },
  { code: "GB", name: "United Kingdom" }, { code: "CA", name: "Canada" }, { code: "JP", name: "Japan" },
  { code: "AU", name: "Australia" }, { code: "IN", name: "India" }, { code: "CN", name: "China" },
  { code: "ZA", name: "South Africa" }, { code: "AE", name: "UAE" }, { code: "UY", name: "Uruguay" },
  { code: "PY", name: "Paraguay" }, { code: "BO", name: "Bolivia" }, { code: "EC", name: "Ecuador" },
  { code: "VE", name: "Venezuela" }, { code: "CR", name: "Costa Rica" }, { code: "PA", name: "Panama" },
  { code: "DO", name: "Dominican Republic" }, { code: "GT", name: "Guatemala" }, { code: "HN", name: "Honduras" },
].sort((a, b) => a.name.localeCompare(b.name));

type Tab = "overview" | "personal" | "documents" | "travelers" | "preferences"
  | "loyalty" | "payments" | "bookings" | "alerts" | "notifications"
  | "security" | "privacy" | "help";

interface FullProfile {
  account: { email: string; firstName: string; lastName: string; phone: string | null;
    profileImageUrl: string | null; memberSince: string | null;
    emailVerified: boolean; hasPassword: boolean };
  personal: { fullName: string | null; dateOfBirth: string | null;
    emergencyContactName: string | null; emergencyContactPhone: string | null;
    preferredDestinations: string[]; accessibilityNeeds: string | null };
  address: { addressLine1: string | null; addressLine2: string | null;
    city: string | null; stateProvince: string | null;
    postalCode: string | null; country: string | null };
  registrationMissing: string[];
  documents: any[]; travelers: any[]; preferences: any; loyaltyPrograms: any[];
  paymentMethods: any[]; priceAlerts: any[]; notifications: any; consents: any;
  bookings: any[]; bookingsCount: number;
}

const card = "bg-[#0a1f4d] border border-white/20 rounded-[5px] p-5 shadow-xl";
const inputCls = "bg-white/10 border-white/30 text-white placeholder:text-blue-200/60 rounded-[5px] h-12 text-base";
const labelCls = "text-blue-100 text-sm font-medium";
const selectCls = "w-full bg-[#0a1f4d] border border-white/30 text-white rounded-[5px] h-12 px-3 text-base";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className={labelCls}>{label}</Label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange, testId }: {
  label: string; checked: boolean; onChange: (v: boolean) => void; testId?: string;
}) {
  return (
    <button type="button" onClick={() => onChange(!checked)} data-testid={testId}
      aria-pressed={checked}
      className={`w-full flex items-center justify-between gap-3 p-4 rounded-[5px] border text-left text-base font-medium min-h-[56px] ${
        checked ? "bg-emerald-500/20 border-emerald-300/60 text-white" : "bg-white/5 border-white/20 text-blue-100"}`}>
      <span>{label}</span>
      {checked && <CheckCircle className="h-6 w-6 text-emerald-300 shrink-0" />}
    </button>
  );
}

function ChoiceRow({ label, value, options, onChange }: {
  label: string; value: string;
  options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className={labelCls}>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={`px-4 py-3 rounded-[5px] border text-base font-medium min-h-[48px] ${
              value === o.value
                ? "bg-amber-400 text-[#04122e] border-amber-300 font-bold"
                : "bg-white/5 border-white/25 text-white hover:bg-white/15"}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button type="button" variant="outline" onClick={onClick}
      className="rounded-[5px] border-red-300/50 text-red-200 hover:bg-red-500/20 h-11 gap-2">
      <Trash2 className="h-4 w-4" /> {label}
    </Button>
  );
}

export default function Profile() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { t, language, setLanguage } = useI18n() as any;
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>(() => {
    const q = new URLSearchParams(window.location.search);
    return q.get("tab") === "personal" || q.get("focus") ? "personal" : "overview";
  });
  const [draft, setDraft] = useState<FullProfile | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [verifyQueued, setVerifyQueued] = useState(false);
  const [busy, setBusy] = useState("");

  const { data: profile, isLoading } = useQuery<FullProfile>({
    queryKey: ["/api/profile/full"],
    queryFn: async () => {
      const res = await fetch("/api/profile/full", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load profile");
      return res.json();
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (profile) {
      setDraft(JSON.parse(JSON.stringify(profile)));
      setFirstName(profile.account.firstName || "");
      setLastName(profile.account.lastName || "");
      setPhone(profile.account.phone || "");
    }
  }, [profile]);

  // Link direto do checkout/Sênior: abre Dados pessoais e foca o campo
  // que falta — cliente nunca preso sem saber onde completar.
  useEffect(() => {
    if (!draft) return;
    const focus = new URLSearchParams(window.location.search).get("focus");
    if (!focus) return;
    const el = document.getElementById(`profile-field-${focus}`) as HTMLInputElement | null;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
      el.classList.add("ring-2", "ring-amber-300");
    }
  }, [draft !== null, tab]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      await apiRequest("PATCH", "/api/profile", { firstName, lastName, phone });
      const res = await apiRequest("PATCH", "/api/profile/full", {
        personal: draft.personal,
        address: draft.address,
        documents: draft.documents,
        travelers: draft.travelers,
        preferences: draft.preferences,
        loyaltyPrograms: draft.loyaltyPrograms,
        paymentMethods: draft.paymentMethods,
        priceAlerts: draft.priceAlerts,
        notifications: draft.notifications,
        consents: draft.consents,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/profile/full"] });
      queryClient.invalidateQueries({ queryKey: ["/api/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: t("profile.saved_title"), description: t("profile.saved_desc") });
    },
    onError: () => toast({ title: t("profile.error_title"), description: t("profile.error_desc"), variant: "destructive" }),
  });

  const completeness = useMemo(() => {
    if (!draft) return 0;
    const checks = [
      Boolean(firstName && lastName), Boolean(phone),
      Boolean(draft.personal.dateOfBirth), draft.documents.length > 0,
      draft.travelers.length > 0, Boolean(draft.preferences?.homeAirport),
      draft.loyaltyPrograms.length > 0, draft.account.emailVerified,
      Boolean(draft.personal.emergencyContactPhone),
      Boolean(draft.address?.addressLine1 && draft.address?.city &&
        draft.address?.stateProvince && draft.address?.postalCode && draft.address?.country),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [draft, firstName, lastName, phone]);

  if (!authLoading && !user) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#04122e] to-[#0a2470] flex items-center justify-center p-4">
        <div className={`${card} max-w-md w-full text-center space-y-4`}>
          <User className="h-10 w-10 text-amber-300 mx-auto" />
          <h2 className="font-bold text-white text-xl">{t("profile.login_required")}</h2>
          <p className="text-blue-100">{t("profile.login_required_desc")}</p>
          <Button onClick={() => openLoginDialog()}
            className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-12 w-full text-base"
            data-testid="button-login-from-profile">
            {t("nav.signin")}
          </Button>
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; icon: any; label: string }[] = [
    { id: "overview", icon: LayoutGrid, label: t("profile.tab_overview") },
    { id: "personal", icon: User, label: t("profile.tab_personal") },
    { id: "documents", icon: FileText, label: t("profile.tab_documents") },
    { id: "travelers", icon: Users, label: t("profile.tab_travelers") },
    { id: "preferences", icon: SlidersHorizontal, label: t("profile.tab_preferences") },
    { id: "loyalty", icon: Award, label: t("profile.tab_loyalty") },
    { id: "payments", icon: CreditCard, label: t("profile.tab_payments") },
    { id: "bookings", icon: Briefcase, label: t("profile.tab_bookings") },
    { id: "alerts", icon: Bell, label: t("profile.tab_alerts") },
    { id: "notifications", icon: MessageCircle, label: t("profile.tab_notifications") },
    { id: "security", icon: Lock, label: t("profile.tab_security") },
    { id: "privacy", icon: Eye, label: t("profile.tab_privacy") },
    { id: "help", icon: Sparkles, label: t("profile.tab_help") },
  ];

  const patch = (fn: (d: FullProfile) => void) =>
    setDraft((prev) => {
      if (!prev) return prev;
      const next = JSON.parse(JSON.stringify(prev));
      fn(next);
      return next;
    });

  const memberSince = draft?.account.memberSince
    ? new Date(draft.account.memberSince).toLocaleDateString(
        language === "pt" ? "pt-BR" : language, { day: "2-digit", month: "long", year: "numeric" })
    : "---";

  const saveButton = (
    <Button type="button" onClick={() => saveMutation.mutate()}
      disabled={saveMutation.isPending || !draft}
      className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-12 px-6 gap-2 text-base w-full sm:w-auto"
      data-testid="button-save-profile">
      {saveMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
      {t("profile.save")}
    </Button>
  );

  const countrySelect = (value: string, onChange: (v: string) => void) => (
    <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">—</option>
      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
    </select>
  );

  const docTypeSelect = (issuingCountry: string, value: string, onChange: (v: string) => void) => (
    <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
      {getDocumentTypeOptions(issuingCountry || undefined).map((o) => (
        <option key={o.value} value={o.value}>{o.labelOverride || t(o.labelKey)}</option>
      ))}
    </select>
  );

  return (
    <div className="mt-journey min-h-screen pb-28 md:pb-16">
      <SEO title={t("profile.title")} description={t("profile.subtitle")} path="/profile" noindex={true} />
      <div className="container mx-auto max-w-6xl px-4 pt-6">
        <h1 className="text-3xl md:text-4xl font-bold font-display text-white" data-testid="text-profile-title">
          {t("profile.title")}
        </h1>
        <p className="text-blue-100 mt-1 text-base">{t("profile.subtitle")}</p>
        {(() => {
          const ret = new URLSearchParams(window.location.search).get("return") || "";
          if (!/^\/book\//.test(ret)) return null;
          return (
            <div className="mt-4 rounded-[5px] border border-amber-400/30 bg-amber-400/10 p-4" data-testid="card-return-to-booking">
              <p className="text-sm font-bold leading-relaxed text-amber-100">{t("booking.return_to_flight_desc")}</p>
              <Button type="button" data-testid="button-return-to-booking" onClick={() => setLocation(ret)}
                className="mt-3 h-12 rounded-[5px] bg-amber-400 px-6 text-xs font-black uppercase tracking-[0.15em] text-[#0a1f4d] hover:bg-amber-300">
                {t("booking.return_to_flight_button")}
              </Button>
            </div>
          );
        })()}
        <div className="mt-4"><JourneyHeader miaKey="journey.mia_profile" /></div>

        {(authLoading || isLoading || !draft) ? (
          <div className={`${card} mt-6 animate-pulse space-y-4`}>
            <div className="h-16 w-16 rounded-full bg-white/20" />
            <div className="h-5 w-48 bg-white/20 rounded-[5px]" />
            <div className="h-12 bg-white/10 rounded-[5px]" />
            <div className="h-12 bg-white/10 rounded-[5px]" />
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 items-start">
            {/* Navegação das seções: cartões tocáveis no mobile, coluna no desktop */}
            <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2" aria-label={t("profile.title")}>
              {tabs.map(({ id, icon: Icon, label }) => (
                <button key={id} type="button" onClick={() => setTab(id)}
                  aria-current={tab === id ? "page" : undefined}
                  data-testid={`tab-profile-${id}`}
                  className={`flex items-center gap-3 p-4 rounded-[5px] border text-left font-semibold min-h-[56px] text-[15px] ${
                    tab === id
                      ? "bg-amber-400 text-[#04122e] border-amber-300"
                      : "bg-[#0a1f4d] text-white border-white/20 hover:bg-white/10"}`}>
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            <div className="space-y-5 min-w-0">
              {tab === "overview" && (
                <>
                  <section className={card} data-testid="card-profile-header">
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-full bg-amber-400 flex items-center justify-center text-[#04122e] shrink-0 overflow-hidden">
                        {draft.account.profileImageUrl
                          ? <img src={draft.account.profileImageUrl} alt="" className="h-16 w-16 object-cover" />
                          : <User className="h-8 w-8" />}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-bold text-white text-xl break-words" data-testid="text-profile-name">
                          {`${firstName} ${lastName}`.trim() || t("profile.unnamed")}
                        </h2>
                        <p className="text-blue-100 flex items-center gap-1.5 break-all">
                          <Mail className="h-4 w-4 shrink-0" />
                          <span data-testid="text-profile-email">{draft.account.email}</span>
                        </p>
                        <p className="text-sm mt-1">
                          {draft.account.emailVerified
                            ? <span className="text-emerald-300 inline-flex items-center gap-1"><CheckCircle className="h-4 w-4" />{t("profile.email_verified")}</span>
                            : <span className="text-amber-300">{t("profile.email_unverified")}</span>}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mt-6">
                      <div className="p-4 rounded-[5px] bg-white/10 border border-white/15">
                        <div className="flex items-center gap-2 text-blue-200 mb-1">
                          <Plane className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase tracking-wider">{t("profile.total_trips")}</span>
                        </div>
                        <div className="text-3xl font-bold text-white" data-testid="text-profile-bookings-count">
                          {draft.bookingsCount}
                        </div>
                      </div>
                      <div className="p-4 rounded-[5px] bg-white/10 border border-white/15">
                        <div className="flex items-center gap-2 text-blue-200 mb-1">
                          <Calendar className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase tracking-wider">{t("profile.member_since")}</span>
                        </div>
                        <div className="text-base font-semibold text-white" data-testid="text-profile-member-since">
                          {memberSince}
                        </div>
                      </div>
                    </div>
                    <div className="mt-5">
                      <div className="flex justify-between text-sm text-blue-100 mb-1">
                        <span>{t("profile.completeness")}</span>
                        <span className="font-bold text-white">{completeness}%</span>
                      </div>
                      <div className="h-3 rounded-[5px] bg-white/15 overflow-hidden">
                        <div className="h-full bg-amber-400 transition-all" style={{ width: `${completeness}%` }} />
                      </div>
                    </div>
                  </section>
                  <section className={card}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Button type="button" onClick={() => setTab("bookings")}
                        className="bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-[5px] h-14 gap-2 text-base font-semibold">
                        <Briefcase className="h-5 w-5" /> {t("profile.tab_bookings")}
                      </Button>
                      <Button type="button" onClick={openMia}
                        className="bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-[5px] h-14 gap-2 text-base font-semibold">
                        <Sparkles className="h-5 w-5" /> {t("profile.help_mia")}
                      </Button>
                    </div>
                  </section>
                </>
              )}

              {tab === "personal" && (
                <section className={`${card} space-y-5`} data-testid="card-profile-form">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label={t("profile.first_name")}>
                      <Input className={inputCls} value={firstName} onChange={(e) => setFirstName(e.target.value)} data-testid="input-profile-firstname" />
                    </Field>
                    <Field label={t("profile.last_name")}>
                      <Input className={inputCls} value={lastName} onChange={(e) => setLastName(e.target.value)} data-testid="input-profile-lastname" />
                    </Field>
                    <Field label={t("profile.full_name")}>
                      <Input className={inputCls} value={draft.personal.fullName || ""}
                        onChange={(e) => patch((d) => { d.personal.fullName = e.target.value; })} />
                    </Field>
                    <Field label={t("profile.date_of_birth")}>
                      <LocalizedDateInput className={inputCls} value={(draft.personal.dateOfBirth || "").slice(0, 10)} onChange={(v) => patch((d) => { d.personal.dateOfBirth = v; })} />
                    </Field>
                    <Field label={t("profile.phone")}>
                      <Input id="profile-field-phone" type="tel" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} data-testid="input-profile-phone" />
                    </Field>
                    <Field label={t("profile.email_label")}>
                      <Input className={`${inputCls} opacity-70`} value={draft.account.email} disabled data-testid="input-profile-email" />
                    </Field>
                    <Field label={t("profile.emergency_name")}>
                      <Input className={inputCls} value={draft.personal.emergencyContactName || ""}
                        onChange={(e) => patch((d) => { d.personal.emergencyContactName = e.target.value; })} />
                    </Field>
                    <Field label={t("profile.emergency_phone")}>
                      <Input type="tel" className={inputCls} value={draft.personal.emergencyContactPhone || ""}
                        onChange={(e) => patch((d) => { d.personal.emergencyContactPhone = e.target.value; })} />
                    </Field>
                  </div>
                  <div className="border-t border-white/15 pt-5 space-y-4">
                    <div>
                      <h3 className="text-white font-bold text-lg">{t("profile.address_title")}</h3>
                      <p className="text-blue-100 text-sm">{t("profile.address_desc")}</p>
                      {(draft.registrationMissing?.length ?? 0) > 0 && (
                        <p className="text-amber-300 text-sm font-semibold mt-1" data-testid="text-registration-missing">
                          {t("profile.address_missing")} {draft.registrationMissing.join(", ")}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label={t("profile.address_street")}>
                        <Input id="profile-field-addressLine1" className={inputCls} value={draft.address?.addressLine1 || ""}
                          autoComplete="street-address" data-testid="input-profile-street"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), addressLine1: e.target.value } as any; })} />
                      </Field>
                      <Field label={t("profile.address_line2")}>
                        <Input id="profile-field-addressLine2" className={inputCls} value={draft.address?.addressLine2 || ""}
                          data-testid="input-profile-line2"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), addressLine2: e.target.value } as any; })} />
                      </Field>
                      <Field label={t("profile.address_city")}>
                        <Input id="profile-field-city" className={inputCls} value={draft.address?.city || ""}
                          autoComplete="address-level2" data-testid="input-profile-city"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), city: e.target.value } as any; })} />
                      </Field>
                      <Field label={t("profile.address_state")}>
                        <Input id="profile-field-stateProvince" className={inputCls} value={draft.address?.stateProvince || ""}
                          autoComplete="address-level1" data-testid="input-profile-state"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), stateProvince: e.target.value } as any; })} />
                      </Field>
                      <Field label={t("profile.address_zip")}>
                        <Input id="profile-field-postalCode" className={inputCls} value={draft.address?.postalCode || ""}
                          autoComplete="postal-code" data-testid="input-profile-zip"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), postalCode: e.target.value } as any; })} />
                      </Field>
                      <Field label={t("profile.address_country")}>
                        <select id="profile-field-country" className={selectCls} value={draft.address?.country || ""}
                          autoComplete="country" data-testid="select-profile-country"
                          onChange={(e) => patch((d) => { d.address = { ...(d.address || {}), country: e.target.value } as any; })}>
                          <option value="">—</option>
                          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                        </select>
                      </Field>
                    </div>
                  </div>
                  <Field label={t("profile.preferred_destinations")}>
                    <Input className={inputCls} value={(draft.personal.preferredDestinations || []).join(", ")}
                      onChange={(e) => patch((d) => {
                        d.personal.preferredDestinations = e.target.value.split(",").map((s) => s.trim()).filter(Boolean);
                      })} />
                  </Field>
                  <Field label={t("profile.accessibility_needs")}>
                    <Input className={inputCls} value={draft.personal.accessibilityNeeds || ""}
                      onChange={(e) => patch((d) => { d.personal.accessibilityNeeds = e.target.value; })} />
                  </Field>
                  {saveButton}
                </section>
              )}

              {tab === "documents" && (
                <section className="space-y-4">
                  {draft.documents.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.empty_list")}</p></div>}
                  {draft.documents.map((doc: any, i: number) => (
                    <div key={doc.id || i} className={`${card} space-y-4`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label={t("profile.issuing_country")}>
                          {countrySelect(doc.issuingCountry || "", (v) => patch((d) => {
                            d.documents[i].issuingCountry = v;
                            d.documents[i].type = resolveDocumentTypeForCountry(d.documents[i].type, v);
                          }))}
                        </Field>
                        <Field label={t("profile.doc_type")}>
                          {docTypeSelect(doc.issuingCountry || "", doc.type || "passport",
                            (v) => patch((d) => { d.documents[i].type = v; }))}
                        </Field>
                        <Field label={t("profile.doc_number")}>
                          <Input className={inputCls} value={doc.number || ""}
                            onChange={(e) => patch((d) => { d.documents[i].number = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.doc_expiry")}>
                          <LocalizedDateInput className={inputCls} value={doc.expiryDate || ""} onChange={(v) => patch((d) => { d.documents[i].expiryDate = v; })} />
                        </Field>
                        <Field label={t("profile.holder_name")}>
                          <Input className={inputCls} value={doc.holderName || ""}
                            onChange={(e) => patch((d) => { d.documents[i].holderName = e.target.value; })} />
                        </Field>
                      </div>
                      <RemoveButton label={t("profile.remove")}
                        onClick={() => patch((d) => { d.documents.splice(i, 1); })} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline"
                      onClick={() => patch((d) => { d.documents.push({ id: crypto.randomUUID(), type: "passport", issuingCountry: "", number: "", holderName: "", expiryDate: "" }); })}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 gap-2 text-base">
                      <Plus className="h-5 w-5" /> {t("profile.add")}
                    </Button>
                    {saveButton}
                  </div>
                </section>
              )}

              {tab === "travelers" && (
                <section className="space-y-4">
                  {draft.travelers.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.empty_list")}</p></div>}
                  {draft.travelers.map((tr: any, i: number) => (
                    <div key={tr.id || i} className={`${card} space-y-4`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label={t("profile.first_name")}>
                          <Input className={inputCls} value={tr.firstName || ""}
                            onChange={(e) => patch((d) => { d.travelers[i].firstName = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.last_name")}>
                          <Input className={inputCls} value={tr.lastName || ""}
                            onChange={(e) => patch((d) => { d.travelers[i].lastName = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.relationship")}>
                          <select className={selectCls} value={tr.relationship || "other"}
                            onChange={(e) => patch((d) => { d.travelers[i].relationship = e.target.value; })}>
                            {["spouse", "child", "parent", "sibling", "friend", "other"].map((r) => (
                              <option key={r} value={r}>{t(`profile.rel_${r}`)}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label={t("profile.date_of_birth")}>
                          <LocalizedDateInput className={inputCls} value={tr.dateOfBirth || ""} onChange={(v) => patch((d) => { d.travelers[i].dateOfBirth = v; })} />
                        </Field>
                        <Field label={t("profile.issuing_country")}>
                          {countrySelect(tr.documentIssuingCountry || "", (v) => patch((d) => {
                            d.travelers[i].documentIssuingCountry = v;
                            d.travelers[i].documentType = resolveDocumentTypeForCountry(d.travelers[i].documentType || "passport", v);
                          }))}
                        </Field>
                        <Field label={t("profile.doc_type")}>
                          {docTypeSelect(tr.documentIssuingCountry || "", tr.documentType || "passport",
                            (v) => patch((d) => { d.travelers[i].documentType = v; }))}
                        </Field>
                        <Field label={t("profile.doc_number")}>
                          <Input className={inputCls} value={tr.documentNumber || ""}
                            onChange={(e) => patch((d) => { d.travelers[i].documentNumber = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.doc_expiry")}>
                          <LocalizedDateInput className={inputCls} value={tr.documentExpiry || ""} onChange={(v) => patch((d) => { d.travelers[i].documentExpiry = v; })} />
                        </Field>
                      </div>
                      <RemoveButton label={t("profile.remove")}
                        onClick={() => patch((d) => { d.travelers.splice(i, 1); })} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline"
                      onClick={() => patch((d) => { d.travelers.push({ id: crypto.randomUUID(), firstName: "", lastName: "", relationship: "other", dateOfBirth: "", documentType: "passport", documentIssuingCountry: "", documentNumber: "", documentExpiry: "" }); })}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 gap-2 text-base">
                      <Plus className="h-5 w-5" /> {t("profile.add")}
                    </Button>
                    {saveButton}
                  </div>
                </section>
              )}

              {tab === "preferences" && (
                <section className={`${card} space-y-6`}>
                  <ChoiceRow label={t("profile.seat")} value={draft.preferences?.seat || "no_preference"}
                    onChange={(v) => patch((d) => { d.preferences = { ...d.preferences, seat: v }; })}
                    options={[
                      { value: "window", label: t("profile.seat_window") },
                      { value: "aisle", label: t("profile.seat_aisle") },
                      { value: "middle", label: t("profile.seat_middle") },
                      { value: "no_preference", label: t("profile.no_preference") },
                    ]} />
                  <ChoiceRow label={t("profile.meal")} value={draft.preferences?.meal || "no_preference"}
                    onChange={(v) => patch((d) => { d.preferences = { ...d.preferences, meal: v }; })}
                    options={["standard", "vegetarian", "vegan", "kosher", "halal", "gluten_free", "diabetic", "child", "no_preference"]
                      .map((v) => ({ value: v, label: v === "no_preference" ? t("profile.no_preference") : v.replace("_", " ") }))} />
                  <ChoiceRow label={t("profile.cabin")} value={draft.preferences?.cabin || "economy"}
                    onChange={(v) => patch((d) => { d.preferences = { ...d.preferences, cabin: v }; })}
                    options={["economy", "premium_economy", "business", "first"]
                      .map((v) => ({ value: v, label: v.replace("_", " ") }))} />
                  <ChoiceRow label={t("profile.language")} value={draft.preferences?.language || language}
                    onChange={(v) => { patch((d) => { d.preferences = { ...d.preferences, language: v }; }); setLanguage(v); }}
                    options={[{ value: "pt", label: "Português" }, { value: "en", label: "English" }, { value: "es", label: "Español" }]} />
                  <ChoiceRow label={t("profile.currency")} value={draft.preferences?.currency || "USD"}
                    onChange={(v) => patch((d) => { d.preferences = { ...d.preferences, currency: v }; })}
                    options={["USD", "BRL", "EUR"].map((v) => ({ value: v, label: v }))} />
                  <Field label={t("profile.home_airport")}>
                    <Input className={inputCls} value={draft.preferences?.homeAirport || ""}
                      onChange={(e) => patch((d) => { d.preferences = { ...d.preferences, homeAirport: e.target.value }; })} />
                  </Field>
                  <Field label={t("profile.accessibility_needs")}>
                    <Input className={inputCls} value={draft.preferences?.accessibility || ""}
                      onChange={(e) => patch((d) => { d.preferences = { ...d.preferences, accessibility: e.target.value }; })} />
                  </Field>
                  <Toggle label={t("profile.senior_mode")} checked={Boolean(draft.preferences?.seniorMode)}
                    onChange={(v) => patch((d) => { d.preferences = { ...d.preferences, seniorMode: v }; })} />
                  {saveButton}
                </section>
              )}

              {tab === "loyalty" && (
                <section className="space-y-4">
                  {draft.loyaltyPrograms.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.empty_list")}</p></div>}
                  {draft.loyaltyPrograms.map((l: any, i: number) => (
                    <div key={l.id || i} className={`${card} space-y-4`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label={t("profile.loyalty_program")}>
                          <Input className={inputCls} value={l.program || ""}
                            onChange={(e) => patch((d) => { d.loyaltyPrograms[i].program = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.loyalty_number")}>
                          <Input className={inputCls} value={l.memberNumber || ""}
                            onChange={(e) => patch((d) => { d.loyaltyPrograms[i].memberNumber = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.holder_name")}>
                          <Input className={inputCls} value={l.holderName || ""}
                            onChange={(e) => patch((d) => { d.loyaltyPrograms[i].holderName = e.target.value; })} />
                        </Field>
                      </div>
                      <RemoveButton label={t("profile.remove")}
                        onClick={() => patch((d) => { d.loyaltyPrograms.splice(i, 1); })} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline"
                      onClick={() => patch((d) => { d.loyaltyPrograms.push({ id: crypto.randomUUID(), program: "", memberNumber: "", holderName: "" }); })}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 gap-2 text-base">
                      <Plus className="h-5 w-5" /> {t("profile.add")}
                    </Button>
                    {saveButton}
                  </div>
                </section>
              )}

              {tab === "payments" && (
                <section className="space-y-4">
                  <div className={card}>
                    <p className="text-blue-100 flex gap-2"><Shield className="h-5 w-5 text-emerald-300 shrink-0" />{t("profile.payment_note")}</p>
                  </div>
                  {draft.paymentMethods.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.empty_list")}</p></div>}
                  {draft.paymentMethods.map((p: any, i: number) => (
                    <div key={p.id || i} className={`${card} space-y-4`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label={t("profile.card_brand")}>
                          <select className={selectCls} value={p.brand || "other"}
                            onChange={(e) => patch((d) => { d.paymentMethods[i].brand = e.target.value; })}>
                            {["visa", "mastercard", "amex", "discover", "other"].map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label={t("profile.card_last4")}>
                          <Input className={inputCls} inputMode="numeric" maxLength={4} value={p.last4 || ""}
                            onChange={(e) => patch((d) => { d.paymentMethods[i].last4 = e.target.value.replace(/\D/g, "").slice(0, 4); })} />
                        </Field>
                        <Field label={t("profile.card_expiry")}>
                          <div className="flex gap-2">
                            <Input className={inputCls} inputMode="numeric" maxLength={2} placeholder="MM" value={p.expMonth || ""}
                              onChange={(e) => patch((d) => { d.paymentMethods[i].expMonth = e.target.value.replace(/\D/g, "").slice(0, 2); })} />
                            <Input className={inputCls} inputMode="numeric" maxLength={4} placeholder="AAAA" value={p.expYear || ""}
                              onChange={(e) => patch((d) => { d.paymentMethods[i].expYear = e.target.value.replace(/\D/g, "").slice(0, 4); })} />
                          </div>
                        </Field>
                        <Field label={t("profile.holder_name")}>
                          <Input className={inputCls} value={p.holderName || ""}
                            onChange={(e) => patch((d) => { d.paymentMethods[i].holderName = e.target.value; })} />
                        </Field>
                      </div>
                      <Toggle label={t("profile.card_default")} checked={Boolean(p.isDefault)}
                        onChange={(v) => patch((d) => {
                          d.paymentMethods.forEach((m: any, j: number) => { m.isDefault = v && j === i; });
                        })} />
                      <RemoveButton label={t("profile.remove")}
                        onClick={() => patch((d) => { d.paymentMethods.splice(i, 1); })} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline"
                      onClick={() => patch((d) => { d.paymentMethods.push({ id: crypto.randomUUID(), brand: "visa", last4: "", expMonth: "", expYear: "", holderName: "", isDefault: false }); })}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 gap-2 text-base">
                      <Plus className="h-5 w-5" /> {t("profile.add")}
                    </Button>
                    {saveButton}
                  </div>
                </section>
              )}

              {tab === "bookings" && (
                <section className="space-y-4">
                  {draft.bookings.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.bookings_empty")}</p></div>}
                  {draft.bookings.map((b: any, i: number) => (
                    <div key={b.referenceCode || i} className={card}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm text-blue-200">{t("profile.booking_code")}</p>
                          <p className="text-xl font-bold text-white">{b.referenceCode || "—"}</p>
                        </div>
                        <span className="px-3 py-1.5 rounded-[5px] bg-white/10 border border-white/20 text-white text-sm font-semibold">
                          {b.status || "—"}
                        </span>
                      </div>
                      <p className="text-blue-100 mt-3">
                        {[b.destination, b.departureDate, b.returnDate].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-white font-semibold mt-1">
                        {t("profile.booking_total")}: {b.currency} {Number(b.totalPrice || 0).toFixed(2)}
                      </p>
                    </div>
                  ))}
                  <Button type="button" onClick={() => setLocation("/my-trips")}
                    className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-12 px-6 gap-2 text-base w-full sm:w-auto">
                    <Briefcase className="h-5 w-5" /> {t("profile.see_all_trips")}
                  </Button>
                </section>
              )}

              {tab === "alerts" && (
                <section className="space-y-4">
                  {draft.priceAlerts.length === 0 && <div className={card}><p className="text-blue-100">{t("profile.empty_list")}</p></div>}
                  {draft.priceAlerts.map((a: any, i: number) => (
                    <div key={a.id || i} className={`${card} space-y-4`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label={t("profile.alert_origin")}>
                          <Input className={inputCls} value={a.origin || ""}
                            onChange={(e) => patch((d) => { d.priceAlerts[i].origin = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.alert_destination")}>
                          <Input className={inputCls} value={a.destination || ""}
                            onChange={(e) => patch((d) => { d.priceAlerts[i].destination = e.target.value; })} />
                        </Field>
                        <Field label={t("profile.alert_departure")}>
                          <LocalizedDateInput className={inputCls} value={a.departureDate || ""} onChange={(v) => patch((d) => { d.priceAlerts[i].departureDate = v; })} />
                        </Field>
                        <Field label={t("profile.alert_return")}>
                          <LocalizedDateInput className={inputCls} value={a.returnDate || ""} onChange={(v) => patch((d) => { d.priceAlerts[i].returnDate = v; })} />
                        </Field>
                        <Field label={t("profile.alert_max_price")}>
                          <Input type="number" min="0" className={inputCls} value={a.maxPrice ?? ""}
                            onChange={(e) => patch((d) => { d.priceAlerts[i].maxPrice = e.target.value ? Number(e.target.value) : null; })} />
                        </Field>
                      </div>
                      <Toggle label={t("profile.alert_active")} checked={a.active !== false}
                        onChange={(v) => patch((d) => { d.priceAlerts[i].active = v; })} />
                      <RemoveButton label={t("profile.remove")}
                        onClick={() => patch((d) => { d.priceAlerts.splice(i, 1); })} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline"
                      onClick={() => patch((d) => { d.priceAlerts.push({ id: crypto.randomUUID(), origin: "", destination: "", departureDate: "", returnDate: "", maxPrice: null, active: true }); })}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 gap-2 text-base">
                      <Plus className="h-5 w-5" /> {t("profile.add")}
                    </Button>
                    {saveButton}
                  </div>
                </section>
              )}

              {tab === "notifications" && (
                <section className={`${card} space-y-3`}>
                  <Toggle label={t("profile.notif_booking")} checked={draft.notifications?.bookingUpdates !== false}
                    onChange={(v) => patch((d) => { d.notifications = { ...d.notifications, bookingUpdates: v }; })} />
                  <Toggle label={t("profile.notif_price")} checked={Boolean(draft.notifications?.priceAlerts)}
                    onChange={(v) => patch((d) => { d.notifications = { ...d.notifications, priceAlerts: v }; })} />
                  <Toggle label={t("profile.notif_promo")} checked={Boolean(draft.notifications?.promotions)}
                    onChange={(v) => patch((d) => { d.notifications = { ...d.notifications, promotions: v }; })} />
                  <Toggle label={t("profile.notif_email")} checked={draft.notifications?.channelEmail !== false}
                    onChange={(v) => patch((d) => { d.notifications = { ...d.notifications, channelEmail: v }; })} />
                  <Toggle label={t("profile.notif_whatsapp")} checked={Boolean(draft.notifications?.channelWhatsapp)}
                    onChange={(v) => patch((d) => { d.notifications = { ...d.notifications, channelWhatsapp: v }; })} />
                  <div className="pt-3 space-y-3">
                    <Toggle label={t("profile.consent_terms")} checked={Boolean(draft.consents?.terms)}
                      onChange={(v) => patch((d) => { d.consents = { ...d.consents, terms: v }; })} />
                    <Toggle label={t("profile.consent_privacy")} checked={Boolean(draft.consents?.privacy)}
                      onChange={(v) => patch((d) => { d.consents = { ...d.consents, privacy: v }; })} />
                    <Toggle label={t("profile.consent_marketing")} checked={Boolean(draft.consents?.marketing)}
                      onChange={(v) => patch((d) => { d.consents = { ...d.consents, marketing: v }; })} />
                    <Toggle label={t("profile.consent_sharing")} checked={Boolean(draft.consents?.dataSharing)}
                      onChange={(v) => patch((d) => { d.consents = { ...d.consents, dataSharing: v }; })} />
                  </div>
                  {saveButton}
                </section>
              )}

              {tab === "security" && (
                <section className="space-y-4">
                  <div className={`${card} space-y-4`} data-testid="card-security-info">
                    <p className="text-white flex items-center gap-2 font-semibold">
                      <Shield className="h-5 w-5 text-emerald-300" />
                      {draft.account.emailVerified ? t("profile.email_verified") : t("profile.email_unverified")}
                    </p>
                    {!draft.account.emailVerified && (
                      verifyQueued
                        ? <p className="text-blue-100">{t("profile.verify_queued")}</p>
                        : <Button type="button" disabled={busy === "verify"}
                            onClick={async () => {
                              setBusy("verify");
                              try { await apiRequest("POST", "/api/profile/request-email-verification", {}); setVerifyQueued(true); }
                              catch { toast({ title: t("profile.error_title"), variant: "destructive" }); }
                              setBusy("");
                            }}
                            className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-12 px-6 text-base">
                            {t("profile.verify_email")}
                          </Button>
                    )}
                    <Button type="button" variant="outline" disabled={busy === "sessions"}
                      onClick={async () => {
                        setBusy("sessions");
                        try {
                          await apiRequest("POST", "/api/profile/sign-out-others", {});
                          toast({ title: t("profile.sign_out_others_done") });
                        } catch { toast({ title: t("profile.error_title"), variant: "destructive" }); }
                        setBusy("");
                      }}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 px-6 text-base">
                      {t("profile.sign_out_others")}
                    </Button>
                  </div>
                  {draft.account.hasPassword && (
                    <div className={`${card} space-y-4`}>
                      <h3 className="text-white font-bold text-lg flex items-center gap-2">
                        <Lock className="h-5 w-5 text-amber-300" /> {t("profile.change_password")}
                      </h3>
                      <Field label={t("profile.current_password")}>
                        <Input type="password" className={inputCls} value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
                      </Field>
                      <Field label={t("profile.new_password")}>
                        <Input type="password" className={inputCls} value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
                      </Field>
                      <Button type="button" disabled={busy === "password" || newPassword.length < 8}
                        onClick={async () => {
                          setBusy("password");
                          try {
                            await apiRequest("POST", "/api/profile/change-password", { currentPassword, newPassword });
                            setCurrentPassword(""); setNewPassword("");
                            toast({ title: t("profile.password_changed") });
                          } catch { toast({ title: t("profile.password_error"), variant: "destructive" }); }
                          setBusy("");
                        }}
                        className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-12 px-6 text-base w-full sm:w-auto">
                        {t("profile.change_password")}
                      </Button>
                    </div>
                  )}
                </section>
              )}

              {tab === "privacy" && (
                <section className="space-y-4">
                  <div className={card}>
                    <Button type="button" variant="outline"
                      onClick={() => { window.location.href = "/api/profile/export"; }}
                      className="rounded-[5px] border-white/30 text-white hover:bg-white/10 h-12 px-6 gap-2 text-base">
                      <Download className="h-5 w-5" /> {t("profile.export_data")}
                    </Button>
                  </div>
                  <div className={`${card} space-y-4 border-red-300/40`}>
                    <h3 className="text-white font-bold text-lg">{t("profile.delete_account")}</h3>
                    <p className="text-blue-100">{t("profile.delete_warning")}</p>
                    {draft.account.hasPassword && (
                      <Field label={t("profile.current_password")}>
                        <Input type="password" className={inputCls} value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)} autoComplete="current-password" />
                      </Field>
                    )}
                    <Button type="button" disabled={busy === "delete"}
                      onClick={async () => {
                        setBusy("delete");
                        try {
                          await apiRequest("POST", "/api/profile/delete-account", { password: deletePassword });
                          window.location.href = "/";
                        } catch { toast({ title: t("profile.password_error"), variant: "destructive" }); setBusy(""); }
                      }}
                      className="bg-red-600 hover:bg-red-500 text-white font-bold rounded-[5px] h-12 px-6 text-base w-full sm:w-auto">
                      {t("profile.delete_confirm")}
                    </Button>
                  </div>
                </section>
              )}

              {tab === "help" && (
                <section className={`${card} space-y-4`}>
                  <Button type="button" onClick={openMia}
                    className="bg-amber-400 hover:bg-amber-300 text-[#04122e] font-bold rounded-[5px] h-14 px-6 gap-2 text-base w-full">
                    <Sparkles className="h-5 w-5" /> {t("profile.help_mia")}
                  </Button>
                  <a href={`https://wa.me/${AGENCY_WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer"
                    className="flex items-center justify-center gap-2 h-14 rounded-[5px] border border-emerald-300/50 text-emerald-200 font-semibold text-base hover:bg-emerald-500/15">
                    <MessageCircle className="h-5 w-5" /> {t("profile.help_whatsapp")}
                  </a>
                  <p className="text-blue-100 flex items-center gap-2">
                    <Phone className="h-4 w-4" /> +1 (862) 350-1161
                    <span className="mx-1">·</span>
                    <Mail className="h-4 w-4" /> contato@michelstravel.com
                  </p>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
