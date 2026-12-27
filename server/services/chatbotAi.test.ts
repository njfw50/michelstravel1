import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  compactMessagesForGroq,
  createChatCompletionWithChain,
  getChatbotAiStatus,
  resetChatbotAiChainForTests,
} from "./chatbotAi";

/** Servidor mock OpenAI-compatível: registra o corpo e responde como mandado. */
function mockProvider(handler: (body: any) => { status: number; json: any }) {
  const seen: any[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      seen.push(body);
      const { status, json } = handler(body);
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(json));
    });
  });
  return new Promise<{ url: string; seen: any[]; close: () => void }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as any).port;
      resolve({ url: `http://127.0.0.1:${port}/v1`, seen, close: () => server.close() });
    });
  });
}

const okReply = (text: string) => ({
  status: 200,
  json: { choices: [{ message: { role: "assistant", content: text } }] },
});
const quotaError = {
  status: 429,
  json: { error: { message: "quota exceeded", type: "rate_limit" } },
};

function setEnv(vars: Record<string, string | undefined>) {
  for (const k of ["GEMINI_API_KEY", "GROQ_API_KEY", "GEMINI_BASE_URL", "GROQ_BASE_URL", "AI_PROVIDER", "GROQ_MODEL"]) {
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  resetChatbotAiChainForTests();
}

const bigHistory = [
  { role: "system", content: "PERSONA ".repeat(2000) },
  { role: "system", content: "BASE 64 ENTRADAS ".repeat(2000) },
  ...Array.from({ length: 12 }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    content: `mensagem ${i} ` + "x".repeat(900),
  })),
  { role: "user", content: "quero voo pra Lisboa em março" },
];

test("Gemini ok: responde no primário, Groq nem é chamado", async () => {
  const gemini = await mockProvider(() => okReply("resposta gemini"));
  const groq = await mockProvider(() => okReply("resposta groq"));
  setEnv({ GEMINI_API_KEY: "test-gemini", GROQ_API_KEY: "test-groq", GEMINI_BASE_URL: gemini.url, GROQ_BASE_URL: groq.url });
  const out = await createChatCompletionWithChain({ messages: bigHistory, max_tokens: 512, tools: [{ type: "function" }] });
  assert.equal(out.choices[0].message.content, "resposta gemini");
  assert.equal(groq.seen.length, 0);
  const status = getChatbotAiStatus();
  assert.deepEqual(status.chain.map((c) => c.provider), ["gemini", "groq"]);
  assert.equal(status.groqConfigured, true);
  assert.equal(status.reserveProvider, "groq");
  gemini.close(); groq.close();
});

test("Gemini falha (429 cota): cai pro Groq com prompt curto, sem tools, teto 300", async () => {
  const gemini = await mockProvider(() => quotaError);
  const groq = await mockProvider(() => okReply("resposta reserva groq"));
  setEnv({ GEMINI_API_KEY: "test-gemini", GROQ_API_KEY: "test-groq", GEMINI_BASE_URL: gemini.url, GROQ_BASE_URL: groq.url });
  const out = await createChatCompletionWithChain({ messages: bigHistory, max_tokens: 512, tools: [{ type: "function" }], tool_choice: "auto" });
  assert.equal(out.choices[0].message.content, "resposta reserva groq");
  assert.equal(groq.seen.length, 1);
  const sent = groq.seen[0];
  assert.equal(sent.model, "llama-3.1-8b-instant");
  assert.equal(sent.tools, undefined);
  assert.equal(sent.max_tokens, 300);
  const totalChars = sent.messages.reduce((n: number, m: any) => n + String(m.content).length, 0);
  assert.ok(totalChars < 8000, `prompt reserva curto: ${totalChars} chars`);
  assert.ok(!JSON.stringify(sent.messages).includes("BASE 64 ENTRADAS"), "base grande não vai pra reserva");
  assert.match(sent.messages[0].content, /Michel's Travel/);
  assert.equal(sent.messages[sent.messages.length - 1].content, "quero voo pra Lisboa em março");
  gemini.close(); groq.close();
});

test("Gemini e Groq falham: lança e quem chama usa o fallback local seguro", async () => {
  const gemini = await mockProvider(() => quotaError);
  const groq = await mockProvider(() => quotaError);
  setEnv({ GEMINI_API_KEY: "test-gemini", GROQ_API_KEY: "test-groq", GEMINI_BASE_URL: gemini.url, GROQ_BASE_URL: groq.url });
  await assert.rejects(() => createChatCompletionWithChain({ messages: bigHistory }));
  gemini.close(); groq.close();
});

test("Sem chave Groq: status mostra reserva não configurada (presidente cola o secret)", () => {
  setEnv({ GEMINI_API_KEY: "test-gemini" });
  const status = getChatbotAiStatus();
  assert.equal(status.provider, "gemini");
  assert.equal(status.groqConfigured, false);
  assert.deepEqual(status.chain[1], { provider: "groq", model: "llama-3.1-8b-instant", configured: false });
});

test("compactMessagesForGroq: últimas 6 falas truncadas + sistema curto", () => {
  const compact = compactMessagesForGroq(bigHistory);
  assert.equal(compact.length, 7);
  assert.equal(compact[0].role, "system");
  assert.ok(compact.every((m) => m.content.length <= 2600));
});
