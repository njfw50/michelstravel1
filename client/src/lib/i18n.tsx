import React, { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback, useMemo } from "react";

// 1. Automatic Typing: TS reads your JSON to determine available keys
import pt from "../locales/pt.json";
import en from "../locales/en.json";
import es from "../locales/es.json";

type Language = "pt" | "en" | "es";
const translations: Record<Language, any> = { pt, en, es };

// Traduções do painel encapsuladas (20/dez/2026): fora do bundle
// público, carregadas só quando o caminho direto do painel abre.
let adminTranslationsLoaded = false;
export async function loadAdminTranslations(): Promise<void> {
  if (adminTranslationsLoaded) return;
  const [adminPt, adminEn, adminEs] = await Promise.all([
    import("../locales/admin-pt.json"),
    import("../locales/admin-en.json"),
    import("../locales/admin-es.json"),
  ]);
  translations.pt.admin = adminPt.default;
  translations.en.admin = adminEn.default;
  translations.es.admin = adminEs.default;
  adminTranslationsLoaded = true;
}

// Simplified to avoid recursion overflows in production builds
type TranslationKeys = string;

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;

  t: (key: TranslationKeys, params?: Record<string, string | number>) => string;
  isLoading: boolean;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

// Sincroniza o idioma do documento — o ÚNICO lugar que escreve
// documentElement.lang / body[lang]. Rodada 3 (re-QA item a): antes,
// dois efeitos escreviam (i18n + useLanguageIntegrity) e o da
// integridade lia ANTES do outro (efeito de filho roda antes do pai),
// então a cada troca ele avisava "Doc=pt, Escolhido=en" e o atributo
// ficava uma troca atrás. Agora a troca é síncrona em setLanguage e o
// layout effect cobre a primeira pintura.
function applyDocumentLang(lang: Language) {
  if (typeof document === "undefined") return;
  const tag = lang === "pt" ? "pt-BR" : lang;
  document.documentElement.lang = tag;
  document.body.setAttribute("lang", tag);
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Safe initialization for SSR and Browser.
  // Rodada 9 (higiene de dados): PT é o padrão quando NÃO há
  // preferência salva. Antes, o idioma do navegador vencia — um
  // cliente brasileiro com navegador em inglês abria o site em
  // inglês. A escolha explícita do usuário (localStorage) nunca é
  // sobrescrita; só a ausência de escolha cai para PT.
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === "undefined") return "pt";
    const saved = localStorage.getItem("michels-travel-lang") as Language;
    if (["pt", "en", "es"].includes(saved)) return saved;
    return "pt";
  });

  const [isLoading, setIsLoading] = useState(false);

  // Layout effect: roda ANTES da pintura — a primeira tela já nasce
  // com o lang certo, sem o flash de idioma errado.
  useLayoutEffect(() => {
    applyDocumentLang(language);
  }, [language]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "michels-travel-lang" && e.newValue) {
        const newLang = e.newValue as Language;
        if (newLang !== language && ["pt", "en", "es"].includes(newLang)) {
          setLanguageState(newLang);
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    // Síncrono: o documento já está no idioma novo antes do React
    // re-renderizar — nada lê o atributo velho depois da troca.
    applyDocumentLang(lang);
    setIsLoading(true);
    setLanguageState(lang);
    localStorage.setItem("michels-travel-lang", lang);
    setTimeout(() => setIsLoading(false), 300);
  }, []);

  // 2. Optimized translation function with efficient lookup
  const t = useCallback((key: TranslationKeys | string, params?: Record<string, string | number>) => {
    const getNestedValue = (obj: any, path: string) => {
      if (!obj || !path) return undefined;
      if (obj[path]) return obj[path];
      return path.split('.').reduce((acc, part) => acc && acc[part], obj);
    };

    // Attempt 1: Current Language
    let value = getNestedValue(translations[language], key);

    // Attempt 2: Fallback to English
    if (typeof value !== "string" && language !== "en") {
      value = getNestedValue(translations["en"], key);
    }

    // Attempt 3: Humanized Emergency Rendering
    if (typeof value !== "string") {
      const parts = key.split('.');
      const rawLabel = parts[parts.length - 1] || key;
      return rawLabel
        .replace(/_/g, ' ')
        .replace(/([A-Z])/g, ' $1')
        .trim()
        .replace(/^\w/, (c) => c.toUpperCase());
    }

    if (params) {
      return value.replace(/{(\w+)}/g, (_: string, k: string) => {
        return params[k]?.toString() ?? `{${k}}`;
      });
    }

    return value;
  }, [language]);

  const contextValue = useMemo(() => ({
    language,
    setLanguage,
    t,
    isLoading
  }), [language, setLanguage, t, isLoading]);

  return (
    <I18nContext.Provider value={contextValue}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within an I18nProvider");
  return ctx;
}