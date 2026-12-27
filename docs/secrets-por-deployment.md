# Secrets por deployment — só nomes, nunca valores

Item 7 do lote Código Canônico (presidente 22/dez/2026). Inventário por
`grep process.env` no código: **58 nomes**. Este documento e o
`.env.example` trazem **só nomes e finalidade** — valor de segredo
nunca vai para chat, doc, commit ou log; só na tela de segredo do
deployment, colado pelo presidente.

Conferência sem vazar valor: `node script/check-env-names.mjs
--profile preview|production|sandbox` (lista PRESENTE/AUSENTE por
nome; reprova se faltar obrigatória ou houver proibida presente).

Legenda: **●** obrigatória no perfil · **○** opcional/fail-closed (sem
ela o recurso desliga ou recusa, sem inventar) · **✕** proibida/tem que
estar ausente · **—** plataforma injeta ou não se aplica.

> Produção hoje roda em **modo teste, cobrança real desligada** (ordem
> do presidente). A coluna "Produção" abaixo é a da **virada** para
> cobrança real, que só acontece com ordem expressa dele. Até lá, vale
> o conjunto de teste e nenhuma chave live entra sem essa ordem.

## Core

| Nome | Finalidade | Produção | Preview redesign-2027 | Sandbox/local |
|---|---|:---:|:---:|:---:|
| `NODE_ENV` | ambiente do processo | ● | ● | ○ |
| `PORT` | porta HTTP (plataforma injeta) | — | — | ○ |
| `APP_URL` | URL pública do próprio deployment (links/retorno) | ● | ● (URL do preview) | ○ |
| `DATABASE_URL` | banco do deployment | ● | ● | ● |
| `SESSION_SECRET` | assinatura de sessão/JWT — sem ela há fallback fraco com aviso: tratar como obrigatória | ● | ● | ● |
| `ADMIN_PASSWORD_HASH` | hash da senha do `/admin` (scrypt/bcrypt) | ● | ● | ○ |
| `ADMIN_PASSWORD` | **legado texto puro** — apagar depois que o hash entrar | ✕ | ✕ | ✕ |

## Nuitee / LiteAPI

| Nome | Finalidade | Produção | Preview | Sandbox |
|---|---|:---:|:---:|:---:|
| `NUITEE_SANDBOX_API_KEY` | chave `sand_` server-side | ✕ | ● | ● |
| `NUITEE_SANDBOX_PUBLISHABLE_KEY` | publishable sandbox (SDK pagamento) | ✕ | ● | ● |
| `NUITEE_PRODUCTION_API_KEY` | chave `prod_` server-side | ● | ✕ | ✕ |
| `NUITEE_PRODUCTION_PUBLISHABLE_KEY` | publishable produção | ● | ✕ | ✕ |
| `NUITEE_EUR_USD_RATE` | câmbio EUR→USD da taxa de emissão; sem ele o preço Nuitee recusa (fail-closed) | ● | ● | ● |
| `NUITEE_WEBHOOK_SECRET` | Authentication Token do webhook; sem ele webhook = 401 | ● | ○ | ○ |
| `NUITEE_WEBHOOK_SIGNING_SECRET` | assinatura SHA-512 opcional (suporte habilita) | ○ | ○ | ○ |

Sem chave do modo ativo ou com interruptor desligado, nada chama a
Nuitee (`missing_key`/`provider_disabled`). Hotel sem margem válida
também recusa (`missing_margin`, ver `docs/nuitee-comissao-gate.md`).

## Stripe

| Nome | Finalidade | Produção | Preview | Sandbox |
|---|---|:---:|:---:|:---:|
| `STRIPE_TEST_SECRET_KEY` | secret test server-side | ○¹ | ● | ● |
| `STRIPE_TEST_PUBLISHABLE_KEY` | publishable test | ○¹ | ● | ● |
| `STRIPE_TEST_WEBHOOK_SECRET` | assinatura webhook test; sem ela entrega não verifica | ○¹ | ● | ○ |
| `STRIPE_LIVE_SECRET_KEY` | secret live — só na virada, com ordem dele | ● | ✕ | ✕ |
| `STRIPE_LIVE_PUBLISHABLE_KEY` | publishable live | ● | ✕ | ✕ |
| `STRIPE_LIVE_WEBHOOK_SECRET` | assinatura webhook live | ● | ✕ | ✕ |
| `STRIPE_WEBHOOK_SECRET` | legado (fallback de verificação) | ○ | ○ | ○ |

¹ Hoje a produção está em modo teste, então o par test é o que está
lá; na virada, live entra e test pode sair. Chave que já passou por
chat é regenerada antes do uso.

## Duffel

| Nome | Finalidade | Produção | Preview | Sandbox |
|---|---|:---:|:---:|:---:|
| `DUFFEL_API_TOKEN` | token de teste | ○ | ○ | ○ |
| `DUFFEL_LIVE_TOKEN` | token live | ○ | ✕ | ✕ |
| `DUFFEL_WEBHOOK_SECRET` | assinatura webhook; sem ele webhook recusa | ○ | ○ | ○ |

## E-mail, OAuth, IA, integrações (opcionais/fail-closed)

| Nome | Finalidade | Sem ela |
|---|---|---|
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` | envio de e-mail | e-mail desligado |
| `GITHUB_CLIENT_ID` `GITHUB_CLIENT_SECRET` `GITHUB_CALLBACK_URL` | login GitHub | OAuth indisponível |
| `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` `GOOGLE_CALLBACK_URL` | login Google (fail-closed sem os três; callback por deployment no wrangler) | botão Google some, login só e-mail |
| `AI_PROVIDER` `GEMINI_API_KEY` `GEMINI_BASE_URL` `GROQ_API_KEY` `GROQ_BASE_URL` `GROQ_MODEL` `CHATBOT_PRIMARY_MODEL` `CHATBOT_FALLBACK_MODEL` `CHATBOT_AGENT_MODEL` | Mia/IA (Gemini/Groq) | fallback local |
| `AI_INTEGRATIONS_OPENAI_API_KEY` `AI_INTEGRATIONS_OPENAI_BASE_URL` | integrações Replit (áudio/chat/imagem) | recurso indisponível |
| `FACEBOOK_PAGE_ACCESS_TOKEN` `FACEBOOK_RECIPIENT_ID` | escalação por voz/Messenger | aviso e desligado |
| `GEOAPIFY_API_KEY` `VITE_GEOAPIFY_API_KEY` | geocodificação/autocomplete | rota responde erro honesto |
| `CONNECTOR_API_KEYS_JSON` `CONNECTOR_MODE` | conector público (parado por ordem dele) | fail-closed |

## Plataforma/legado (não colar manualmente)

`REPLIT_DEPLOYMENT`, `REPLIT_CONNECTORS_HOSTNAME`, `REPL_IDENTITY`,
`WEB_REPL_RENEWAL` (injetadas pela plataforma antiga),
`NODE_TLS_REJECT_UNAUTHORIZED` (nunca desligar verificação TLS em
produção), `VOICE_PORT` (servidor de voz local), `SMOKE_URL` (só
script de gate). `CEREBRAS_API_KEY`/`CEREBRAS_BASE_URL` saíram do
`.env.example`: o código atual não lê esses nomes (IA é Gemini/Groq).

## Passo a passo — presidente colando no preview redesign-2027

Objetivo: provar a busca Nuitee sandbox (P8) **só no preview**. Nada
aqui é produção e nada cobra real.

1. Abrir o painel do provedor de hospedagem e selecionar o deployment
   **preview `redesign-2027`** — conferir o nome na tela antes de
   colar qualquer coisa.
   - **Não** é o "Previews Base" (base genérica de previews).
   - **Não** é produção.
   - Secret colado no deployment errado não aparece no preview e a
     busca continua `503 missing_key` — foi esse o sintoma do P8.
2. Na tela de **secrets/variáveis desse deployment**, criar/editar
   (valor colado direto da fonte, nunca pelo chat):
   - `NUITEE_SANDBOX_API_KEY` — chave `sand_` do dashboard Nuitee.
   - `NUITEE_SANDBOX_PUBLISHABLE_KEY` — publishable sandbox do mesmo
     dashboard.
   - `NUITEE_EUR_USD_RATE` — câmbio EUR→USD que ele confirmar
     (número puro, ex. formato `1.08`; confirmar o valor vigente).
   - Conferir se já existem lá: `DATABASE_URL`, `SESSION_SECRET`,
     `ADMIN_PASSWORD_HASH`, `APP_URL` (URL do preview),
     `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_PUBLISHABLE_KEY`,
     `STRIPE_TEST_WEBHOOK_SECRET`. Faltando alguma, colar a de
     **teste** correspondente.
   - Opcional agora: `NUITEE_WEBHOOK_SECRET` (só se for cadastrar o
     webhook apontando para a URL do preview).
3. **Não** colar no preview: `NUITEE_PRODUCTION_*`,
   `STRIPE_LIVE_SECRET_KEY`, `DUFFEL_LIVE_TOKEN`. Preview é teste.
4. Salvar e **redeployar/rolar só o preview** (um lote por vez; sem
   deploy simultâneo). Segredo novo só vale depois do roll.
5. Provar na tela dele: abrir o preview, buscar hotel/voo em modo
   teste e confirmar resultado sem `missing_key`. Se der erro, anotar
   o código exibido — não colar chave em outro deployment para
   "testar".

> **Nunca colar chave sandbox em produção para "resolver" um erro.**
> Sandbox em produção não prova nada, mascara a falta da chave real e
> mistura ambientes. Erro em produção se resolve com a chave de
> produção, na virada, com ordem expressa — ou não se resolve ainda.

## Pendências do presidente

1. Colar `NUITEE_SANDBOX_API_KEY`, `NUITEE_SANDBOX_PUBLISHABLE_KEY` e
   confirmar `NUITEE_EUR_USD_RATE` **no deployment preview
   redesign-2027** (passo a passo acima) e rolar só o preview.
2. `ADMIN_PASSWORD_HASH` no lugar de `ADMIN_PASSWORD` (apagar o texto
   puro) em cada deployment onde ainda existir.
3. Na virada para produção real (ordem separada): conjunto live da
   tabela + gate de comissão (`docs/nuitee-comissao-gate.md`).

## Google no preview — mecanismo que sobrevive a redeploy (27/dez/2026)

Defeito recorrente provado 27/dez/2026: `/api/auth/providers` voltou
`google:false` após deploys do dia, mesmo com ID/secret salvos nas
Settings do preview da branch. Causa: `wrangler preview` usa o
`wrangler.jsonc` da branch como fonte de verdade — variável comum
salva só no dashboard é sobrescrita no redeploy; e secret salvo na
Previews Base só vale para previews novos.

Regra definitiva (doc Cloudflare Workers Previews/Configuration):
1. Não-secretos (`GOOGLE_CLIENT_ID`, `GOOGLE_CALLBACK_URL`) vivem em
   `previews.vars` do `wrangler.jsonc`. Callback já está lá; o ID
   entra no mesmo bloco assim que copiado da tela do Google Cloud
   (client "Michels Travel preview") — ID não é segredo.
2. Secret (`GOOGLE_CLIENT_SECRET`) nunca no repo: gravar como secret
   DO PREVIEW, que sobrevive a redeploy:
   `npx wrangler preview secret put GOOGLE_CLIENT_SECRET --name redesign-2027-fase0`
   (valor digitado/colado no prompt seguro, nunca em chat/log).
   Para previews futuros: `npx wrangler preview base-config secret put GOOGLE_CLIENT_SECRET`.
3. Prova obrigatória após gravar: redeploy de teste do preview e
   `GET /api/auth/providers` → `{"email":true,"google":true}`.
   Se voltar `google:false`, o secret não foi gravado como secret do
   preview (foi variável de dashboard ou Base) — repetir o passo 2.
