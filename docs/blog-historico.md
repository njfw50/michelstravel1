# Blog-histórico — registro de tudo que é postado

Ordem do presidente (25/dez/2026): tudo que for postado entra também no
blog do site, formatado para ele, como histórico consultável por 3 meses.
**Não retroativo**: vale a partir dos posts de 25/dez/2026.

## Como registrar (toda rotina de postagem, logo após publicar)

1. Acrescentar uma entrada em `client/src/data/blog-posts.json` (`posts[]`):
   - `slug`: `AAAA-MM-DD-<resumo-curto>` (único)
   - `title`, `date` (AAAA-MM-DD, dia da publicação), `category`:
     `promocao` | `destino` | `experiencias` | `pessoal` | `betel` | `artigo`
   - `excerpt`: 1–2 frases
   - `body`: parágrafos adaptados ao blog — **sem hashtags de rede social**,
     sem "marca nos comentários"; preço sempre com "verificado em <data>"
     e aviso de sujeito a alteração (post antigo é histórico, não oferta viva)
   - `image`: copiar a arte/foto do post para
     `client/public/images/blog/AAAA-MM-DD-<resumo>.jpg` e referenciar
     `/images/blog/AAAA-MM-DD-<resumo>.jpg`
   - `sourceUrl` + `sourceLabel`: link e onde foi publicado originalmente
   - `priceVerifiedAt` quando houver preço
2. Validar o JSON (`python3 -m json.tool client/src/data/blog-posts.json`).
3. Commit local na branch `redesign-2027-fase0` (preview):
   `feat(blog): registra <post> no histórico`. **Sem push para produção e
   sem deploy** — produção só com ordem separada do presidente, em lote agrupado.
4. Não duplicar: se o slug já existir, não registrar de novo.

## Como a página usa

- `client/src/lib/blog-registry.ts` lê o JSON; `use-blog.ts` mescla com os
  artigos da API/banco (registro vence no mesmo slug). Sem banco (preview),
  o blog não fica vazio.
- `/blog`: busca por texto, filtro por categoria e mês, recente primeiro.
- Janela pública: **90 dias**. Entrada mais antiga sai da listagem, mas
  continua no arquivo (arquivo histórico).

## Alimentador do blog (28/dez/2026, ordem do presidente)

Post/foto entram no alimentador e aparecem no blog **sem novo deploy**.
Preview fase0 primeiro; produção só em lote aprovado separado.

- Leitura pública: `GET /api/blog-feed` (cache curto, 60s),
  `GET /api/blog-feed/post/<slug>`, foto em
  `GET /api/blog-feed/image/<slug>`.
- Escrita protegida (nenhum segredo novo): `POST /api/blog-feed` com
  `x-admin-password` (senha admin existente), ou `Authorization:
  Bearer <JWT admin>`, ou chave de gestão do conector
  (`mt_...`, escopo `admin:read`/`admin:blog`). Sem credencial
  configurada no ambiente, escrita = 503 fail-closed.
- Corpo do POST: mesmo formato do registro (`slug`, `title`, `date`,
  `category`, `excerpt`, `body[]`, `sourceUrl`, `sourceLabel`,
  `priceVerifiedAt`) + foto opcional `imageDataUrl`
  (`data:image/jpeg;base64,...`, até 1,5 MB) ou `image` (URL/caminho).
  Atualizar texto sem reenviar foto mantém a foto. Remover:
  `DELETE /api/blog-feed/post/<slug>` autenticado.
- Mescla no cliente: alimentador vence no mesmo slug; registro
  versionado é o fallback — alimentador vazio/caído nunca deixa o
  blog vazio. Janela pública continua 90 dias, não retroativo.
- Exemplo (notícia Azul): slug `2026-12-28-azul-alta-temporada`,
  categoria `artigo`, arte como `imageDataUrl`, fonte no
  `sourceUrl`. Sem preço no post, sem `priceVerifiedAt`.
- Gate: `npx tsx scripts/gate-blog-feed.ts`.
