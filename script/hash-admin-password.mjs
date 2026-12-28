#!/usr/bin/env node
/**
 * Gera o hash scrypt da senha administrativa (ordem 20/dez/2026).
 *
 * Uso no terminal do presidente (a senha nunca passa pelo chat):
 *   ADMIN_PASSWORD='...' node script/hash-admin-password.mjs
 * Imprime só o hash. Colar o hash no segredo ADMIN_PASSWORD_HASH
 * (Cloudflare) e apagar o segredo ADMIN_PASSWORD em texto puro.
 */
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";

const password = process.env.ADMIN_PASSWORD || "";
if (!password) {
  console.error("Defina ADMIN_PASSWORD no ambiente deste terminal e rode de novo.");
  process.exit(1);
}

const N = 32768, r = 8, p = 1, keylen = 64;
const salt = randomBytes(16);
const derived = await promisify(scrypt)(password, salt, keylen, {
  N, r, p, maxmem: 128 * N * r * 2,
});
console.log(["scrypt", N, r, p, salt.toString("base64"), derived.toString("base64")].join("$"));
