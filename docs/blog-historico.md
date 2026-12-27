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
