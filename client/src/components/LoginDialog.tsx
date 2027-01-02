import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Mail,
  UserRound,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { JourneyProgress } from "@/components/JourneyProgress";

type LoginStep = "login" | "email-signin" | "email-register" | "forgot-password";

interface LoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authError?: string | null;
  initialStep?: LoginStep;
  initialSenior?: boolean;
}

function getAuthErrorMessage(authError: string | null | undefined, t: (key: string) => string) {
  // Rodada 9: os casos de erro do GitHub saíram junto com o botão —
  // login de agência não oferece GitHub. Erro desconhecido cai no genérico.
  switch (authError) {
    default:
      return authError ? t("login.generic_error") || "We could not complete sign-in. Please try again." : null;
  }
}

export function LoginDialog({ open, onOpenChange, authError, initialStep, initialSenior }: LoginDialogProps) {
  const [step, setStep] = useState<LoginStep>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  // Registro completo obrigatório pra comprar (ordem 20/dez/2026 21:00):
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("US");
  const [isLoading, setIsLoading] = useState(false);
  // Lote 2 jornada única: cadastro guiado um dado por vez + sênior.
  const [registerStep, setRegisterStep] = useState(0);
  const [senior, setSenior] = useState(false);
  const [rememberedEmail] = useState(() => {
    try { return localStorage.getItem("mt-known-email") || ""; } catch { return ""; }
  });
  const [formError, setFormError] = useState<string | null>(null);
  const { toast } = useToast();
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    setStep(initialStep || "login");
    setRegisterStep(0);
    setSenior(Boolean(initialSenior));
    setEmail((current) => current || rememberedEmail);
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const authErrorMessage = useMemo(() => getAuthErrorMessage(authError, t), [authError, t]);
  // Google só aparece se o servidor confirmar configuração (fail-closed).
  const [googleEnabled, setGoogleEnabled] = useState(false);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/auth/providers", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!cancelled) setGoogleEnabled(data?.google === true); })
      .catch(() => { if (!cancelled) setGoogleEnabled(false); });
    return () => { cancelled = true; };
  }, [open]);
  const googleButton = googleEnabled ? (
    <Button type="button" variant="outline"
      className="h-14 w-full gap-4 bg-white hover:bg-blue-50 text-[#0a1f44] border-2 border-blue-600 font-black uppercase tracking-[0.2em] text-[10px] rounded-[5px] shadow-2xl transition-all hover:-translate-y-1"
      onClick={() => { window.location.href = "/api/auth/google"; }}>
      <span aria-hidden="true" className="text-base font-black">G</span>
      {t("login.continue_google") || "Continuar com Google"}
    </Button>
  ) : null;
  const isEmailStep = step === "email-signin" || step === "email-register";
  const isRegisterStep = step === "email-register";

  const resetState = () => {
    setStep("login");
    setRegisterStep(0);
    setEmail(rememberedEmail);
    setPassword("");
    setFirstName("");
    setLastName("");
    setIsLoading(false);
    setFormError(null);
    setForgotQueued(false);
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetState();
    }
    onOpenChange(newOpen);
  };

  const handleEmailStepChange = (nextStep: LoginStep) => {
    setStep(nextStep);
    setFormError(null);
    setIsLoading(false);
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);

    try {
      const isRegister = step === "email-register";
      const endpoint = isRegister ? "/api/auth/register" : "/api/login";
      const payload = isRegister
        ? {
            email: email.trim(),
            password,
            firstName: firstName.trim() || undefined,
            lastName: lastName.trim() || undefined,
            phone: phone.trim(),
            addressLine1: addressLine1.trim(),
            city: city.trim(),
            stateProvince: stateProvince.trim(),
            postalCode: postalCode.trim(),
            country: country.trim().toUpperCase(),
          }
        : {
            email: email.trim(),
            password,
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data?.message ||
            (isRegister
              ? t("login.register_failed") || "Could not create your account."
              : t("login.signin_failed") || "Could not sign you in.")
        );
      }

      try { localStorage.setItem("mt-known-email", email.trim()); } catch {}
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      handleOpenChange(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : t("login.generic_error") || "Something went wrong.";
      setFormError(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Esqueci a senha: pedido entra em fila honesta (sem SMTP não há
  // promessa de e-mail automático) — resposta genérica do servidor.
  const [forgotQueued, setForgotQueued] = useState(false);
  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);
    try {
      await fetch("/api/profile/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
        credentials: "include",
      });
      setForgotQueued(true);
    } catch {
      setForgotQueued(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="mt-journey max-w-md max-h-[calc(100dvh-1.5rem)] overflow-hidden border-none p-0 shadow-none">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto bg-white border-2 border-blue-200 rounded-[5px] p-4 sm:p-6 shadow-[0_45px_100px_-20px_rgba(0,0,0,0.4)]" data-testid="login-scroll"
        >
          {/* Top Decorative Gradient */}
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-700 via-blue-500 to-blue-700" />
          
          <div className="relative z-10">
            {step === "login" && (
              <div className="space-y-6">
                <div className="text-center space-y-4">
                  <div className="mx-auto h-14 w-14 rounded-[5px] bg-blue-50 border border-blue-300 flex items-center justify-center mb-4 shadow-xl">
                    <Sparkles className="h-7 w-7 text-blue-700 animate-pulse" />
                  </div>
                  <h2 className="text-2xl font-black text-[#0a1f44] tracking-tight uppercase leading-tight">
                    {t("login.title")}
                  </h2>
                  <p className="text-[#24365e] text-sm font-extrabold uppercase tracking-widest max-w-xs mx-auto">
                    {t("login.description")}
                  </p>
                </div>

                {(authErrorMessage || formError) && (
                  <div className="rounded-[5px] border border-red-300 bg-red-50 px-5 py-4 text-[10px] font-black uppercase tracking-widest text-red-800 flex items-start gap-4">
                    <AlertCircle className="h-5 w-5 shrink-0" />
                    <span className="leading-relaxed">{formError || authErrorMessage}</span>
                  </div>
                )}

                {/* Rodada 9: "Continue with GitHub" removido — resto de
                    desenvolvedor numa agência de viagens. Entrada por
                    e-mail (o Google nunca foi ligado neste diálogo). */}
                <div className="space-y-4">
                  {googleButton}
                  <Button
                    type="button"
                    className="h-14 w-full gap-4 bg-[#0b63e5] hover:bg-[#084fb8] text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-[5px] shadow-2xl shadow-blue-600/20 transition-all hover:-translate-y-1"
                    onClick={() => handleEmailStepChange("email-signin")}
                  >
                    <Mail className="h-5 w-5" />
                    {t("login.continue_email")}
                  </Button>
                </div>

                <div className="pt-8 flex flex-col items-center gap-6">
                   <p className="text-[11px] text-[#24365e] text-center font-bold uppercase tracking-[0.15em] leading-relaxed max-w-xs">
                    {t("login.terms_notice")}
                  </p>
                </div>
              </div>
            )}

            {isEmailStep && (
              <div className={senior ? "space-y-5 text-lg" : "space-y-4"}>
                <JourneyProgress current={isRegisterStep ? 2 : 1} senior={senior} />
                <div className="flex items-start gap-3 rounded-[5px] border border-blue-300 bg-blue-50 px-3 py-2" data-testid="mia-guide">
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-blue-800" />
                  <p className={senior ? "text-lg font-bold leading-relaxed text-[#0a1f44]" : "text-sm font-bold leading-relaxed text-[#0a1f44]"}>
                    <span className="font-black">MIA · </span>
                    {isRegisterStep
                      ? t(["login_extra.mia_step_account","login_extra.mia_step_phone","login_extra.mia_step_address","login_extra.mia_step_review"][registerStep])
                      : rememberedEmail && email === rememberedEmail
                        ? t("login_extra.remembered")
                        : t("login_extra.mia_intro")}
                  </p>
                  <button type="button" onClick={() => setSenior(!senior)} aria-pressed={senior}
                    className="ml-auto shrink-0 rounded-[5px] border border-blue-300 px-3 py-2 text-xs font-black uppercase tracking-widest text-[#0a1f44] hover:bg-blue-50">
                    A+ {t("login_extra.senior_mode")}
                  </button>
                </div>
                <div className="text-center space-y-1.5">
                   <div className="mx-auto h-10 w-10 rounded-[5px] bg-blue-50 border border-blue-300 flex items-center justify-center shadow-xl">
                    <UserRound className="h-5 w-5 text-blue-700" />
                  </div>
                  <h2 className="text-2xl font-black text-[#0a1f44] tracking-tighter uppercase leading-none">
                    {isRegisterStep ? t("login.create_profile") : t("login.sign_in")}
                  </h2>
                  <p className="text-[#24365e] text-sm font-extrabold uppercase tracking-widest">
                    {isRegisterStep ? t("login.join_desc") : t("login.welcome_back")}
                  </p>
                </div>

                <div className="p-1.5 rounded-[5px] bg-blue-50 border border-blue-200 grid grid-cols-2 gap-1.5 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => handleEmailStepChange("email-signin")}
                    className={cn(
                      "rounded-[5px] py-2 text-[10px] font-black uppercase tracking-widest transition-all",
                      !isRegisterStep ? "bg-blue-600 text-white shadow-xl" : "text-[#24365e] hover:text-[#0a1f44]"
                    )}
                  >
                    {t("login.sign_in")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailStepChange("email-register")}
                    className={cn(
                      "rounded-[5px] py-2 text-[10px] font-black uppercase tracking-widest transition-all",
                      isRegisterStep ? "bg-blue-600 text-white shadow-xl" : "text-[#24365e] hover:text-[#0a1f44]"
                    )}
                  >
                    {t("login.create_account")}
                  </button>
                </div>

                {(authErrorMessage || formError) && (
                  <div className="rounded-[5px] border border-red-300 bg-red-50 px-5 py-4 text-[10px] font-black uppercase tracking-widest text-red-800 flex items-start gap-4">
                    <AlertCircle className="h-5 w-5 shrink-0" />
                    <span>{formError || authErrorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleEmailAuthSubmit} className="space-y-4">
                  {isRegisterStep && registerStep === 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.first_name")}</Label>
                        <Input
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder={t("login.first_name_placeholder")}
                          className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold"
                        />
                      </div>
                      <div className="space-y-1.5">
                         <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.last_name")}</Label>
                        <Input
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder={t("login.last_name_placeholder")}
                          className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold"
                        />
                      </div>
                    </div>
                  )}

                  {(!isRegisterStep || registerStep === 0) && (<>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.email_label")}</Label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("login.email_placeholder")}
                      className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.password_label")}</Label>
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("login.password_placeholder")}
                      className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold"
                      required
                    />
                  </div>


                  </>)}
                  {isRegisterStep && registerStep === 1 && (
                    <>
                      <p className="text-xs font-bold text-blue-800">{t("login.registration_required_note")}</p>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.phone_label")}</Label>
                      <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("login.phone_placeholder")} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                    </>)}
                  {isRegisterStep && registerStep === 2 && (
                    <>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.address_label")}</Label>
                      <Input value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder={""} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                      <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.city_label")}</Label>
                      <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={""} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.state_label")}</Label>
                      <Input value={stateProvince} onChange={(e) => setStateProvince(e.target.value)} placeholder={""} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.postal_label")}</Label>
                      <Input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder={""} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.country_label")}</Label>
                      <Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder={""} required
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold" />
                    </div>
                      </div>
                    </>
                  )}

                  {isRegisterStep && registerStep === 3 && (
                    <div className="space-y-2 rounded-[5px] border border-blue-200 bg-blue-50 px-5 py-4 text-[#0a1f44]" data-testid="register-review">
                      <p className="font-black uppercase tracking-widest text-blue-800">{t("login_extra.review_title")}</p>
                      <p className="font-bold">{firstName} {lastName}</p>
                      <p>{email}</p>
                      <p>{phone}</p>
                      <p>{addressLine1}, {city}, {stateProvince} {postalCode}, {country}</p>
                    </div>
                  )}
                  <div className="sticky bottom-0 -mx-4 sm:-mx-6 px-4 sm:px-6 pb-1 pt-3 space-y-2 bg-white" data-testid="login-actions">
                    {!isRegisterStep && (
                      <div className="text-right">
                        <button
                          type="button"
                          data-testid="login-forgot"
                          className="min-h-8 text-[11px] font-black uppercase tracking-widest text-blue-300 underline-offset-4 hover:text-blue-800 hover:underline transition-colors"
                          onClick={() => { setForgotQueued(false); handleEmailStepChange("forgot-password"); }}
                        >
                          {t("login.forgot_password")}
                        </button>
                      </div>
                    )}
                    {isRegisterStep && registerStep < 3 ? (
                      <Button type="button" data-testid="register-next"
                        disabled={
                          (registerStep === 0 && (!email.trim() || !password)) ||
                          (registerStep === 1 && !phone.trim()) ||
                          (registerStep === 2 && (!addressLine1.trim() || !city.trim() || !stateProvince.trim() || !postalCode.trim() || !country.trim()))
                        }
                        onClick={() => setRegisterStep(registerStep + 1)}
                        className="h-14 w-full bg-[#0b63e5] hover:bg-[#084fb8] text-white font-black uppercase tracking-[0.2em] text-sm rounded-[5px] shadow-2xl">
                        {t("login_extra.next")} →
                      </Button>
                    ) : (
                    <Button
                      type="submit"
                      data-testid="login-submit"
                      disabled={isLoading || !email.trim() || !password || (isRegisterStep && (!phone.trim() || !addressLine1.trim() || !city.trim() || !stateProvince.trim() || !postalCode.trim() || !country.trim()))}
                      className="h-14 w-full gap-4 bg-[#0b63e5] hover:bg-[#084fb8] text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-[5px] shadow-2xl transition-all"
                    >
                      {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
                      {isRegisterStep ? t("login.create_account_button") : t("login.sign_in_button")}
                    </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      className="h-10 w-full text-slate-400 font-black uppercase tracking-widest text-[10px] gap-3 rounded-[5px] hover:text-white"
                      onClick={() => isRegisterStep && registerStep > 0 ? setRegisterStep(registerStep - 1) : handleEmailStepChange("login")}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      {t("login.back")}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {step === "forgot-password" && (
              <div className="space-y-6">
                <div className="text-center space-y-4">
                  <div className="mx-auto h-14 w-14 rounded-[5px] bg-blue-50 border border-blue-300 flex items-center justify-center mb-4 shadow-xl">
                    <Mail className="h-7 w-7 text-blue-700" />
                  </div>
                  <h2 className="text-2xl font-black text-[#0a1f44] tracking-tighter uppercase leading-none">
                    {t("login.forgot_password")}
                  </h2>
                  <p className="text-[#24365e] text-sm font-extrabold uppercase tracking-widest">
                    {t("login.forgot_desc")}
                  </p>
                </div>

                {forgotQueued ? (
                  <div className="space-y-4">
                    <p className="rounded-[5px] border border-blue-500/20 bg-blue-500/10 px-5 py-4 text-sm font-bold text-blue-800 leading-relaxed">
                      {t("login.forgot_queued")}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-10 w-full text-slate-400 font-black uppercase tracking-widest text-[10px] gap-3 rounded-[5px] hover:text-white"
                      onClick={() => handleEmailStepChange("email-signin")}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      {t("login.back")}
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase tracking-widest text-[#24365e] pl-1">{t("login.email_label")}</Label>
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t("login.email_placeholder")}
                        className="h-12 bg-white border-2 border-blue-300 rounded-[5px] text-[#0a1f44] placeholder:text-[#33456b] focus:border-blue-600 font-bold"
                        required
                        autoFocus
                      />
                    </div>
                    <div className="sticky bottom-0 -mx-4 sm:-mx-6 px-4 sm:px-6 pb-1 pt-3 space-y-2 bg-white" data-testid="login-actions">
                      <Button
                        type="submit"
                        disabled={isLoading || !email.trim()}
                        className="h-14 w-full gap-4 bg-[#0b63e5] hover:bg-[#084fb8] text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-[5px] shadow-2xl transition-all"
                      >
                        {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
                        {t("login.forgot_button")}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-10 w-full text-slate-400 font-black uppercase tracking-widest text-[10px] gap-3 rounded-[5px] hover:text-white"
                        onClick={() => handleEmailStepChange("email-signin")}
                      >
                        <ArrowLeft className="h-4 w-4" />
                        {t("login.back")}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
