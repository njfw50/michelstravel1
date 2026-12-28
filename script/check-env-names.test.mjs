// Regressão item 7 (22/dez/2026): check-env-names lista só nomes e
// presença — valor sentinela nunca aparece na saída (função nem CLI).
// Rodar: node --test script/check-env-names.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkEnvNames, evaluateProfile, ENV_NAMES } from "./check-env-names.mjs";

const SENTINEL = "VALOR-SENTINELA-QUE-NAO-PODE-VAZAR-12345";
const scriptPath = join(dirname(fileURLToPath(import.meta.url)), "check-env-names.mjs");

test("checkEnvNames: presença por nome, sem nenhum valor", () => {
  const env = { NUITEE_SANDBOX_API_KEY: SENTINEL, DATABASE_URL: SENTINEL, SESSION_SECRET: "undefined" };
  const results = checkEnvNames(env);
  assert.equal(results.length, ENV_NAMES.length);
  assert.equal(results.find((r) => r.name === "NUITEE_SANDBOX_API_KEY").present, true);
  assert.equal(results.find((r) => r.name === "SESSION_SECRET").present, false); // "undefined" = ausente
  assert.equal(results.find((r) => r.name === "STRIPE_LIVE_SECRET_KEY").present, false);
  assert.ok(!JSON.stringify(results).includes(SENTINEL), "valor vazou no resultado");
});

test("evaluateProfile: preview reprova sem obrigatória e com live presente", () => {
  const incomplete = evaluateProfile("preview", { NUITEE_SANDBOX_API_KEY: SENTINEL });
  assert.equal(incomplete.ok, false);
  assert.ok(incomplete.missingRequired.includes("NUITEE_EUR_USD_RATE"));

  const withLive = evaluateProfile("preview", { STRIPE_LIVE_SECRET_KEY: SENTINEL });
  assert.equal(withLive.ok, false);
  assert.deepEqual(withLive.forbiddenPresent, ["STRIPE_LIVE_SECRET_KEY"]);
  assert.ok(!JSON.stringify(withLive).includes(SENTINEL), "valor vazou na avaliação");
});

test("evaluateProfile: sandbox Nuitee em produção é proibido", () => {
  const r = evaluateProfile("production", { NUITEE_SANDBOX_API_KEY: SENTINEL });
  assert.equal(r.ok, false);
  assert.deepEqual(r.forbiddenPresent, ["NUITEE_SANDBOX_API_KEY"]);
});

test("CLI: saída não contém valor, só nomes e PRESENTE/AUSENTE", () => {
  const env = { ...process.env, NUITEE_SANDBOX_API_KEY: SENTINEL, DATABASE_URL: SENTINEL };
  const out = execFileSync(process.execPath, [scriptPath], { env, encoding: "utf8" });
  assert.ok(out.includes("NUITEE_SANDBOX_API_KEY"));
  assert.ok(out.includes("PRESENTE"));
  assert.ok(!out.includes(SENTINEL), "valor vazou na saída da CLI");

  const json = execFileSync(process.execPath, [scriptPath, "--json"], { env, encoding: "utf8" });
  assert.ok(!json.includes(SENTINEL), "valor vazou no JSON da CLI");
  assert.equal(JSON.parse(json).names.find((n) => n.name === "DATABASE_URL").present, true);
});
