/* Gate do alimentador do blog: inserir -> listar -> foto -> remover,
   escrita sem credencial recusada, post inválido recusado.
   Rodar: npx tsx scripts/gate-blog-feed.ts */
import { handleFeedRequest, MemoryFeedStore } from "../src/blog-feed-core";

async function main() {
  const store = new MemoryFeedStore();
  const env = { ADMIN_PASSWORD: "gate-test-only" };
  const base = "https://preview.invalid/api/blog-feed";
  let failures = 0;
  const check = (name: string, ok: boolean) => {
    console.log(`${ok ? "ok" : "FAIL"} - ${name}`);
    if (!ok) failures++;
  };

  // 1x1 jpeg mínimo (bytes quaisquer servem p/ o gate de transporte)
  const imgB64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
  const post = {
    slug: "2026-12-28-teste-alimentador",
    title: "Teste do alimentador",
    date: "2026-12-28",
    category: "artigo",
    excerpt: "Post de teste do gate.",
    body: ["Primeiro parágrafo.", "Segundo parágrafo."],
    imageDataUrl: `data:image/jpeg;base64,${imgB64}`,
  };

  // escrita sem credencial: recusada
  let res = await handleFeedRequest(
    new Request(base, { method: "POST", body: JSON.stringify(post) }), env, store);
  check("escrita sem credencial = 401", res.status === 401);

  // sem nenhuma credencial configurada: fail-closed 503
  res = await handleFeedRequest(
    new Request(base, { method: "POST", body: JSON.stringify(post) }), {}, store);
  check("sem credencial configurada = 503 fail-closed", res.status === 503);

  // post inválido (data retroativa): recusado mesmo autenticado
  res = await handleFeedRequest(
    new Request(base, {
      method: "POST",
      headers: { "x-admin-password": "gate-test-only" },
      body: JSON.stringify({ ...post, date: "2026-12-01" }),
    }), env, store);
  check("post retroativo = 400", res.status === 400);

  // inserir autenticado
  res = await handleFeedRequest(
    new Request(base, {
      method: "POST",
      headers: { "x-admin-password": "gate-test-only" },
      body: JSON.stringify(post),
    }), env, store);
  check("inserir autenticado = 201", res.status === 201);

  // listar público com cache curto
  res = await handleFeedRequest(new Request(base), env, store);
  const list = await res.json();
  check("listar público traz o post", list.posts?.[0]?.slug === post.slug);
  check("cache curto na leitura", (res.headers.get("cache-control") || "").includes("max-age=60"));

  // foto servida pelo alimentador
  res = await handleFeedRequest(new Request(`${base}/image/${post.slug}`), env, store);
  check("foto do alimentador = 200 jpeg", res.status === 200 && res.headers.get("content-type") === "image/jpeg");

  // atualizar texto sem reenviar foto mantém a foto
  res = await handleFeedRequest(
    new Request(base, {
      method: "POST",
      headers: { "x-admin-password": "gate-test-only" },
      body: JSON.stringify({ ...post, title: "Teste atualizado", imageDataUrl: undefined }),
    }), env, store);
  const updated = await res.json();
  check("atualizar mantém foto", res.status === 201 && updated.post.hasImage === true);

  // remover autenticado; lista volta vazia (cliente cai no registro)
  res = await handleFeedRequest(
    new Request(`${base}/post/${post.slug}`, {
      method: "DELETE", headers: { "x-admin-password": "gate-test-only" },
    }), env, store);
  check("remover autenticado = 200", res.status === 200);
  res = await handleFeedRequest(new Request(base), env, store);
  check("lista vazia após remover", (await res.json()).posts.length === 0);

  if (failures) { console.error(`${failures} falha(s)`); process.exit(1); }
  console.log("gate-blog-feed: tudo ok");

}
main();
