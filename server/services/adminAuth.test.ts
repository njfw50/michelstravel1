import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { constantTimeEqual, hashAdminPassword, verifyAdminPassword } from "./adminAuth";

test("hash scrypt: formato encapsulado, senha certa passa, errada não", async () => {
  const stored = await hashAdminPassword("senha-de-teste-123");
  assert.match(stored, /^scrypt\$32768\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.equal(stored.includes("senha-de-teste-123"), false);
  assert.deepEqual(
    await verifyAdminPassword("senha-de-teste-123", { ADMIN_PASSWORD_HASH: stored }),
    { ok: true, via: "hash" },
  );
  assert.deepEqual(
    await verifyAdminPassword("outra-senha", { ADMIN_PASSWORD_HASH: stored }),
    { ok: false, reason: "invalid" },
  );
});

test("hash bcrypt também é aceito", async () => {
  const stored = await bcrypt.hash("senha-de-teste-123", 10);
  assert.deepEqual(
    await verifyAdminPassword("senha-de-teste-123", { ADMIN_PASSWORD_HASH: stored }),
    { ok: true, via: "hash" },
  );
  assert.equal((await verifyAdminPassword("x", { ADMIN_PASSWORD_HASH: stored })).ok, false);
});

test("hash presente vence texto puro legado", async () => {
  const stored = await hashAdminPassword("nova-senha");
  const env = { ADMIN_PASSWORD_HASH: stored, ADMIN_PASSWORD: "velha-senha" };
  assert.equal((await verifyAdminPassword("velha-senha", env)).ok, false);
  assert.equal((await verifyAdminPassword("nova-senha", env)).ok, true);
});

test("legado texto puro: tempo constante, sem hash configurado", async () => {
  assert.deepEqual(
    await verifyAdminPassword("abc", { ADMIN_PASSWORD: "abc" }),
    { ok: true, via: "legacy" },
  );
  assert.equal((await verifyAdminPassword("abd", { ADMIN_PASSWORD: "abc" })).ok, false);
  assert.equal((await verifyAdminPassword("", { ADMIN_PASSWORD: "abc" })).ok, false);
});

test("sem credencial configurada: not_configured, nunca abre", async () => {
  assert.deepEqual(await verifyAdminPassword("qualquer", {}), {
    ok: false,
    reason: "not_configured",
  });
  assert.equal((await verifyAdminPassword(undefined, {})).ok, false);
});

test("hash malformado não abre nem quebra", async () => {
  for (const stored of ["scrypt$lixo", "scrypt$0$0$0$$", "$2b$invalido", "texto-puro"]) {
    assert.equal(
      (await verifyAdminPassword("texto-puro", { ADMIN_PASSWORD_HASH: stored })).ok,
      false,
      stored,
    );
  }
});

test("constantTimeEqual", () => {
  assert.equal(constantTimeEqual("a", "a"), true);
  assert.equal(constantTimeEqual("a", "b"), false);
  assert.equal(constantTimeEqual("", "a"), false);
});
