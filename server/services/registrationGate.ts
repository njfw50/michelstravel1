// Gate estrutural de compra (ordem presidente 20/dez/2026 21:00 EST):
// compra/emissão SÓ com login cadastrado completo — e-mail, telefone e
// endereço obrigatórios no registro, inclusive no fluxo Sênior.
// Fail-closed no servidor: UI burlada não compra.

export type RegistrationLang = "pt" | "en" | "es";

export interface RegistrationData {
  email?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export type MissingField =
  | "email" | "phone" | "addressLine1" | "city"
  | "stateProvince" | "postalCode" | "country";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Telefone com código do país: + seguido de 8–15 dígitos (E.164).
const PHONE_RE = /^\+[1-9]\d{7,14}$/;

export function normalizePhone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\s().-]/g, "");
}

export function isValidEmail(raw: unknown): boolean {
  return typeof raw === "string" && EMAIL_RE.test(raw.trim());
}

export function isValidPhone(raw: unknown): boolean {
  return PHONE_RE.test(normalizePhone(raw));
}

const clean = (v: unknown, max = 160): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

export function sanitizeRegistration(input: Record<string, unknown>): Required<RegistrationData> {
  const addr = (input.address && typeof input.address === "object")
    ? input.address as Record<string, unknown> : input;
  return {
    email: clean(input.email, 254).toLowerCase(),
    phone: normalizePhone(input.phone),
    addressLine1: clean(addr.addressLine1 ?? addr.street),
    city: clean(addr.city, 100),
    stateProvince: clean(addr.stateProvince ?? addr.state, 100),
    postalCode: clean(addr.postalCode ?? addr.zip, 20),
    country: clean(addr.country, 2).toUpperCase(),
  };
}

export function missingRegistrationFields(data: RegistrationData): MissingField[] {
  const missing: MissingField[] = [];
  if (!isValidEmail(data.email)) missing.push("email");
  if (!isValidPhone(data.phone)) missing.push("phone");
  if (!clean(data.addressLine1)) missing.push("addressLine1");
  if (!clean(data.city)) missing.push("city");
  if (!clean(data.stateProvince)) missing.push("stateProvince");
  if (!clean(data.postalCode)) missing.push("postalCode");
  if (!/^[A-Z]{2}$/.test(clean(data.country).toUpperCase())) missing.push("country");
  return missing;
}

export function isRegistrationComplete(data: RegistrationData): boolean {
  return missingRegistrationFields(data).length === 0;
}

const LABELS: Record<RegistrationLang, Record<MissingField, string>> = {
  pt: { email: "e-mail válido", phone: "telefone com código do país (ex.: +1 862 555 0100)", addressLine1: "rua e número", city: "cidade", stateProvince: "estado", postalCode: "CEP/ZIP", country: "país" },
  en: { email: "valid email", phone: "phone with country code (e.g. +1 862 555 0100)", addressLine1: "street address", city: "city", stateProvince: "state/province", postalCode: "ZIP/postal code", country: "country" },
  es: { email: "correo válido", phone: "teléfono con código de país (ej.: +1 862 555 0100)", addressLine1: "calle y número", city: "ciudad", stateProvince: "estado/provincia", postalCode: "código postal", country: "país" },
};

export function registrationGateMessage(
  missing: MissingField[], lang: RegistrationLang = "pt", loggedIn = true,
): string {
  const list = missing.map((f) => LABELS[lang][f]).join(", ");
  if (!loggedIn) {
    return {
      pt: "Para comprar, entre ou crie sua conta com e-mail, telefone e endereço cadastrados.",
      en: "To buy, sign in or create your account with email, phone and address on file.",
      es: "Para comprar, inicie sesión o cree su cuenta con correo, teléfono y dirección registrados.",
    }[lang];
  }
  return {
    pt: `Para comprar, complete seu cadastro: falta ${list}. Complete no seu perfil e volte para finalizar.`,
    en: `To buy, complete your registration: missing ${list}. Complete it in your profile and come back to finish.`,
    es: `Para comprar, complete su registro: falta ${list}. Complételo en su perfil y vuelva para finalizar.`,
  }[lang];
}

/** Link direto ao campo que falta: cliente nunca fica preso (20/dez/2026). */
export function completeProfileUrl(missing: MissingField[]): string {
  const focus = missing[0] || "addressLine1";
  return `/profile?tab=personal&focus=${focus}`;
}

export function pickLang(raw: unknown): RegistrationLang {
  const v = typeof raw === "string" ? raw.slice(0, 2).toLowerCase() : "";
  return v === "en" || v === "es" ? v : "pt";
}

/**
 * Middleware fail-closed. `load` devolve os dados de registro do usuário
 * logado (ou null sem login). Sem login ou cadastro incompleto: 401/403
 * com o que falta e caminho direto pro perfil. Nunca chama next().
 */
export function requireCompleteRegistration(
  load: (req: any) => Promise<RegistrationData | null>,
) {
  return async (req: any, res: any, next: any) => {
    try {
      const data = await load(req);
      const lang = pickLang(req.body?.language ?? req.headers?.["accept-language"]);
      if (!data) {
        return res.status(401).json({
          error: registrationGateMessage([], lang, false),
          code: "registration_required",
          missing: ["email", "phone", "addressLine1", "city", "stateProvince", "postalCode", "country"],
          focusField: "email",
          completeProfileUrl: completeProfileUrl(["email"]),
        });
      }
      const missing = missingRegistrationFields(data);
      if (missing.length > 0) {
        return res.status(403).json({
          error: registrationGateMessage(missing, lang, true),
          code: "registration_incomplete",
          missing,
          focusField: missing[0],
          completeProfileUrl: completeProfileUrl(missing),
        });
      }
      return next();
    } catch {
      // Fail-closed: erro ao verificar nunca libera compra.
      return res.status(503).json({ error: "registration_check_failed", code: "registration_check_failed" });
    }
  };
}
