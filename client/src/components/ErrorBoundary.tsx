import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import pt from "../locales/pt.json";
import en from "../locales/en.json";
import es from "../locales/es.json";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

// A11: erro global localizado (PT/EN/ES). O detalhe técnico vai só
// para o log — nunca para a tela do cliente.
const LOCALES = { pt, en, es } as const;
type Lang = keyof typeof LOCALES;

function currentLang(): Lang {
  if (typeof window === "undefined") return "pt";
  const saved = window.localStorage.getItem("michels-travel-lang");
  if (saved === "en" || saved === "es") return saved;
  return "pt";
}

function t(key: "title" | "desc" | "btn_home" | "btn_refresh"): string {
  const lang = currentLang();
  const value = (LOCALES[lang] as any)?.error_boundary?.[key];
  if (typeof value === "string") return value;
  return (LOCALES.en as any)?.error_boundary?.[key] ?? key;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    // Recuperação pós-deploy (28/dez/2026): aba aberta com bundle antigo
    // pode quebrar ao navegar depois de um deploy. Um único reload
    // automático por URL (preserva rota e dados da busca na query)
    // busca o bundle novo; se o erro repetir na mesma URL em 90s,
    // a tela honesta abaixo aparece — nunca loop de reload.
    const staleBundle =
      /chunk|dynamically imported|module script|importing a module|failed to fetch/i.test(
        `${error?.name || ""} ${error?.message || ""}`,
      ) || window.location.pathname === "/search";
    if (!staleBundle) return;
    try {
      const key = `mt-eb-reload:${window.location.pathname}${window.location.search}`;
      const last = Number(window.sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 90_000) {
        window.sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    } catch {
      /* sessionStorage indisponível: fica a tela honesta com botões. */
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
          <div className="bg-white rounded-[5px] shadow-xl p-8 max-w-md w-full text-center border border-slate-100">
            <div className="bg-red-50 w-16 h-16 rounded-[5px] flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="h-8 w-8 text-red-500" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">{t("title")}</h2>
            <p className="text-slate-500 mb-6">
              {t("desc")}
            </p>
            <div className="flex gap-4 justify-center">
              <Button onClick={() => window.location.href = '/'} variant="outline">
                {t("btn_home")}
              </Button>
              <Button onClick={() => window.location.reload()}>
                {t("btn_refresh")}
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
