// Conector Michel's Travel — autenticação por chave (ESQUELETO, não ligado em produção)
// Regras: chave exibida uma vez ao cliente; banco guarda só hash+salt; fail-closed.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type Scope = "read:search" | "read:trips" | "admin:read";

export interface ApiKeyRecord {
  id: string;
  ownerId: string; // cliente dono da chave (ou "gestao" para admin)
  prefix: string; // ex.: "mt_live_…a1b2" — identificável, não secreto
  salt: string;
  keyHash: string; // sha256(salt + chave), hex — nunca a chave em claro
  scopes: Scope[];
  revokedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export function hashKey(salt: string, key: string): string {
  return createHash("sha256").update(salt + ":" + key).digest("hex");
}

/** Gera chave nova. Retorna a chave em claro UMA vez (mostrar ao cliente e descartar). */
export function generateKey(env: "live" | "test", ownerId: string, scopes: Scope[]) {
  const secret = randomBytes(32).toString("base64url");
  const key = `mt_${env}_${secret}`;
  const salt = randomBytes(16).toString("hex");
  const record: ApiKeyRecord = {
    id: randomBytes(8).toString("hex"),
    ownerId,
    prefix: `mt_${env}_…${secret.slice(-4)}`,
    salt,
    keyHash: hashKey(salt, key),
    scopes,
    revokedAt: null,
    expiresAt: null,
    createdAt: new Date().toISOString(),
  };
  return { key, record };
}

/** Verifica a chave apresentada contra os registros. Fail-closed: qualquer dúvida = null. */
export function verifyKey(
  presented: string | undefined,
  records: ApiKeyRecord[],
  now = new Date(),
): ApiKeyRecord | null {
  if (!presented || !presented.startsWith("mt_")) return null;
  for (const r of records) {
    if (r.revokedAt) continue;
    if (r.expiresAt && new Date(r.expiresAt) <= now) continue;
    const candidate = Buffer.from(hashKey(r.salt, presented), "hex");
    const stored = Buffer.from(r.keyHash, "hex");
    if (candidate.length === stored.length && timingSafeEqual(candidate, stored)) return r;
  }
  return null;
}

export function hasScope(record: ApiKeyRecord, scope: Scope): boolean {
  return record.scopes.includes(scope);
}

/** Rate limit simples em memória por chave (produção: mover para banco/Redis). */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  private limitPerMinute: number;
  constructor(limitPerMinute = 60) {
    this.limitPerMinute = limitPerMinute;
  }
  allow(keyId: string, now = Date.now()): boolean {
    const windowStart = now - 60_000;
    const arr = (this.hits.get(keyId) ?? []).filter((t) => t > windowStart);
    if (arr.length >= this.limitPerMinute) {
      this.hits.set(keyId, arr);
      return false;
    }
    arr.push(now);
    this.hits.set(keyId, arr);
    return true;
  }
}
