# Nuitee — comissão 0% na Home × Stays 8,5%: causa, correção e gate pré-produção

Item 6 do lote Código Canônico (ordem do presidente 22/dez/2026:
"Conserta tudo pra o Código Canônico nao ser violado"). Só preview, modo
teste, sem gasto. Nenhuma conta Nuitee foi acessada para este documento;
nenhuma margem foi alterada na conta.

## O sintoma

A Home do dashboard Nuitee mostra aviso de comissão 0%, embora em
Channel Settings o Stays esteja em 8,5% (Flights e Experiences em 0%
de propósito).

## Causa provável do aviso (a confirmar na tela do presidente)

O aviso da Home **não prova** que hotel vende sem margem. Hipóteses, em
ordem de probabilidade:

1. **A Home resume outra vertical ou o padrão da conta** (Flights e/ou
   Experiences, que estão em 0% de propósito, ou um canal/sample de
   demonstração), e não o Stays. Channel Settings é onde o Stays está
   8,5%.
2. **O padrão da conta continua 0%** e só o canal Stays foi ajustado.
   Nesse caso o aviso é sobre o padrão — que, depois da correção abaixo,
   o site nunca usa para hotel, porque sempre envia `margin` explícito.
3. Divergência real no Stays (ex.: salvou em outro canal/ambiente).
   Só a conferência na tela dele (gate abaixo) elimina esta hipótese.

## Evidência no código (o que o site faz)

- `shared/providers.ts`: tarifa padrão da agência
  `agency_margin_percent = 8.5` (8,5%), editável no painel do site.
- `server/services/nuitee.ts` → `nuiteeHotelRates`: lê
  `agency_margin_percent` do registro de provedores e envia `margin`
  explícito no `POST /hotels/rates`. O `margin` enviado prevalece sobre
  o padrão da conta no dashboard.
- `nuiteeEmbeddedPrice` (vertical hotel): **não** soma margem de novo —
  a tarifa devolvida já vem com a margem dentro (46d0e90). Hotel com
  comissão não leva taxa extra da agência (tabela oficial).
- `server/services/nuiteeNormalize.ts` → `normalizeNuiteeHotels`: **não**
  confere comissão na resposta. Ou seja: se a tarifa voltasse sem
  margem, o site não detectaria pela resposta — a proteção tem que ser
  na ida (enviar margin válido) e no gate, não na volta.

## Falha real encontrada e corrigida (fail-closed)

Antes da correção, três caminhos vendiam hotel **sem margem em
silêncio**:

1. Margem ausente no registro → corpo sem `margin` → valia o padrão do
   dashboard (pode ser 0%).
2. Tarifa `agency_margin_percent = 0` aceita pelo painel
   (`validateProviderRegistry` aceita valor ≥ 0) → `margin: 0`
   prevalecia sobre os 8,5% do dashboard.
3. `body.margin` vindo do chamador não era sobrescrito.

Correção em `nuiteeHotelRates` (22/dez/2026):

- Margem ausente, ≤ 0 ou não-finita → recusa a busca de hotel com
  código `missing_margin`, **sem chamar a Nuitee** (fail-closed, igual
  ao gate de chave/interruptor). A rota `/api/hotels/search` traduz
  para erro honesto de indisponibilidade, sem inventar preço.
- Margem válida do painel **sobrescreve** qualquer `body.margin`.
- Regressão em `server/services/nuitee.test.ts`: os três casos
  (ausente/0/não-finita, incl. negativo e infinito) provam que o
  transporte não é chamado; e `body.margin: 0` com painel em 8,5 prova
  que o corpo enviado leva `margin: 8.5`.

Nota de tradição: Flights e Experiences seguem como estavam (0% no
dashboard de propósito; margem/taxas da agência entram no preço
embutido do site). Nada mudou neles.

## Gate pré-produção (objetivo — divergência reprova)

Antes de qualquer ordem de produção com Nuitee, o presidente confere
**na tela dele** (ninguém acessa a conta por ele) e os três itens têm
que bater ao mesmo tempo:

| # | Onde | Tem que estar |
|---|------|---------------|
| 1 | Dashboard Nuitee → Channel Settings → Stays | **8,5%** |
| 2 | Painel do site (`/admin`, registro de provedores Nuitee) → `agency_margin_percent` | **8,5** |
| 3 | Prova sandbox de hotel no preview (busca real em modo teste, na tela dele) | resultados voltam; sem erro `missing_margin`/indisponibilidade por margem |

- Se 1 ≠ 8,5% ou 2 ≠ 8,5: **reprovado** — corrigir a fonte divergente
  antes de produção; não "compensar" um lado com o outro.
- Flights/Experiences em 0% no dashboard **não** reprovam (é de
  propósito), mas o aviso de 0% na Home deve ser identificado: se ele
  for do Stays, reprova; se for de Flights/Experiences/sample,
  registrar e seguir.
- Confirmar também, por escrito com a Nuitee quando houver contato:
  payout/reversão da margem e se a taxa de emissão sai da margem ou
  soma (pendência já registrada em `docs/nuitee-integracao-20261221.md`).

## Pendências do presidente

1. Conferir os itens 1 e 2 do gate na tela dele e dizer de qual
   vertical/canal é o aviso de 0% da Home.
2. Prova sandbox de hotel no preview (item 3) — depende das chaves
   sandbox no deployment preview (item 7, `docs/secrets-por-deployment.md`).
3. Nenhuma alteração de margem na conta foi feita por esta correção;
   se o Stays não estiver em 8,5%, o ajuste é dele no dashboard.
