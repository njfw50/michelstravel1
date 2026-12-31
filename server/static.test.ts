import { test } from "node:test";
import assert from "node:assert/strict";
import { SPA_ROUTE_SET, isMissingAssetPath } from "./static";

test("/voos está no allowlist do servidor (200, não 404)", () => {
  assert.equal(SPA_ROUTE_SET.has("/voos"), true);
  assert.equal(SPA_ROUTE_SET.has("/rota-que-nao-existe"), false);
  assert.equal(isMissingAssetPath("/voos"), false);
});
