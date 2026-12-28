// Testes do esqueleto — rodar: node --test server/connector.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKey, verifyKey, RateLimiter } from "../server/services/connectorAuth.ts";
import { handleConnector } from "../server/services/connectorRoutes.ts";

const cliente = generateKey("test", "cliente-A", ["read:search", "read:trips"]);
const gestao = generateKey("test", "gestao", ["admin:read"]);
const records = [cliente.record, gestao.record];
const deps = {
  listKeys: async () => records,
  searchFlights: async () => [{ totalUsd: 648, verifiedAt: "2026-12-15", link: "/search" }],
  listPackages: async () => [],
  searchHotels: async () => [],
  listTrips: async (owner) => [{ code: "MT-TESTE", owner }],
  getTrip: async (owner, code) => (owner === "cliente-A" && code === "MT-TESTE" ? { code } : null),
  adminPending: async () => ({ pending: [] }),
  mode: "test",
};
const q = new URLSearchParams();
const bearer = (k) => ({ authorization: `Bearer ${k}` });

test("chave válida verifica; errada/revogada não", () => {
  assert.equal(verifyKey(cliente.key, records)?.ownerId, "cliente-A");
  assert.equal(verifyKey("mt_test_errada", records), null);
  assert.equal(verifyKey(cliente.key, [{ ...cliente.record, revokedAt: "2026-12-15" }]), null);
  assert.equal(verifyKey(undefined, records), null);
});

test("banco nunca guarda a chave em claro", () => {
  assert.ok(!JSON.stringify(cliente.record).includes(cliente.key));
});

test("health é público; busca exige chave e escopo", async () => {
  assert.equal((await handleConnector("GET", "/api/connector/v1/health", q, {}, deps)).status, 200);
  assert.equal((await handleConnector("GET", "/api/connector/v1/search/flights", q, {}, deps)).status, 401);
  assert.equal((await handleConnector("GET", "/api/connector/v1/search/flights", q, bearer(cliente.key), deps)).status, 200);
  // chave de gestão não tem read:search; cliente não tem admin:read
  assert.equal((await handleConnector("GET", "/api/connector/v1/search/flights", q, bearer(gestao.key), deps)).status, 403);
  assert.equal((await handleConnector("GET", "/api/connector/v1/admin/pending", q, bearer(cliente.key), deps)).status, 403);
  assert.equal((await handleConnector("GET", "/api/connector/v1/admin/pending", q, bearer(gestao.key), deps)).status, 200);
});

test("isolamento: reserva de outro cliente = 404; escrita = 405", async () => {
  assert.equal((await handleConnector("GET", "/api/connector/v1/my-trips/MT-TESTE", q, bearer(cliente.key), deps)).status, 200);
  assert.equal((await handleConnector("GET", "/api/connector/v1/my-trips/MT-OUTRO", q, bearer(cliente.key), deps)).status, 404);
  assert.equal((await handleConnector("POST", "/api/connector/v1/my-trips", q, bearer(cliente.key), deps)).status, 405);
});

test("rate limit barra acima do teto", () => {
  const rl = new RateLimiter(2);
  assert.ok(rl.allow("k", 1000) && rl.allow("k", 1001) && !rl.allow("k", 1002));
  assert.ok(rl.allow("k", 1000 + 61_000));
});
