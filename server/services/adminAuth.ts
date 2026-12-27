import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcryptjs";

/**
 * Credencial administrativa encapsulada (ordem do presidente 20/dez/2026:
 * "Resolver o caso de exposição e tornar encapsulado e hash").
 *
 * Formato preferido — só hash no ambiente, nunca texto puro:
 *   ADMIN_PASSWORD_HASH=scrypt$N$r$p$saltB64$hashB64
 *   ADMIN_PASSWORD_HASH=$2b$12$... (bcrypt também aceito)
 * Gerar com: node script/hash-admin-password.mjs  (lê a senha do
 * ambiente do terminal do presidente e imprime só o hash).
 *
 * Legado: enquanto ADMIN_PASSWORD (texto puro) existir e o hash não,
 * a comparação é em tempo constante sobre resumos SHA-256 e um aviso
 * único vai ao log do servidor (sem valor). Ao subir o hash no cofre
 * de segredos, apagar ADMIN_PASSWORD — a partir daí texto puro não
 * existe em código, ambiente nem log.
 */

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

export const SCRYPT_PARAMS = { N: 32768, r: 8, p: 1, keylen: 64 } as const;

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const { N, r, p, keylen } = SCRYPT_PARAMS;
  const derived = await scryptAsync(password, salt, keylen, {
    N, r, p, maxmem: 128 * N * r * 2,
  });
  return ["scrypt", N, r, p, salt.toString("base64"), derived.toString("base64")].join("$");
}

async function verifyScrypt(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (![N, r, p].every((n) => Number.isInteger(n) && n > 0) || N > 2 ** 20) return false;
  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4], "base64");
    expected = Buffer.from(parts[5], "base64");
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;
  const derived = await scryptAsync(password, salt, expected.length, {
    N, r, p, maxmem: 128 * N * r * 2,
  });
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

/** Comparação em tempo constante (resumos de tamanho fixo). */
export function constantTimeEqual(a: string, b: string): boolean {
  const da = createHash("sha256").update(a, "utf8").digest();
  const db = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(da, db);
}

let legacyWarned = false;

export type AdminAuthResult =
  | { ok: true; via: "hash" | "legacy" }
  | { ok: false; reason: "not_configured" | "invalid" };

export async function verifyAdminPassword(
  password: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AdminAuthResult> {
  const candidate = typeof password === "string" ? password : "";
  const storedHash = (env.ADMIN_PASSWORD_HASH || "").trim();

  if (storedHash) {
    if (!candidate) return { ok: false, reason: "invalid" };
    try {
      const ok = storedHash.startsWith("scrypt$")
        ? await verifyScrypt(candidate, storedHash)
        : await bcrypt.compare(candidate, storedHash);
      return ok ? { ok: true, via: "hash" } : { ok: false, reason: "invalid" };
    } catch {
      return { ok: false, reason: "invalid" };
    }
  }

  const legacy = env.ADMIN_PASSWORD || "";
  if (!legacy) return { ok: false, reason: "not_configured" };
  if (!legacyWarned) {
    legacyWarned = true;
    console.warn(
      "[admin-auth] ADMIN_PASSWORD em texto puro ainda presente; migrar para ADMIN_PASSWORD_HASH (script/hash-admin-password.mjs) e apagar o texto puro.",
    );
  }
  return candidate && constantTimeEqual(candidate, legacy)
    ? { ok: true, via: "legacy" }
    : { ok: false, reason: "invalid" };
}
