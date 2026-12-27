# Rotina diária — atualização de preços dos pacotes (`/pacotes`)

**Fonte única da verdade:** Expedia TAAP. **Arquivo:** `client/src/data/packages.json`.
**Regra fail-closed (Cân. XXIII):** preço sem verificação fresca (≤ 2 dias
corridos) NÃO aparece — o cartão mostra "Preço a reconfirmar" e o botão vira
pedido de reconfirmação no WhatsApp. A vitrine esvazia sozinha se a rotina
parar. Isso é proposital.

**Retiro Terra Santa — Semana do Natal (ordem do presidente):** janela
25/dez/2026–06/jan/2027, cartão fixo **28/dez/2026–04/jan/2027** (7 noites).
O refresh NUNCA apaga esse cartão nem move as datas para outra semana
(ex.: 05–12/jan). Recotar só as datas canônicas; sem tarifa fresca nelas,
o cartão permanece com preço fail-closed "a reconfirmar", sem número.
A trava está em `shared/retiroTerraSanta.ts` e a regressão
`script/test-retiro-terra-santa.mjs` roda no gate pré-deploy.

## Passo a passo diário (ligado ao drip diário existente)

1. **Recheck no TAAP** — para cada pacote em `packages.json`, cotar de novo
   as mesmas datas, mesmo hotel, 2 pessoas, no Expedia TAAP. Anotar o total
   novo, a data/hora da cotação e qualquer mudança (hotel, noites, taxas).
2. **Atualizar o JSON** — para cada pacote:
   - `price.amount` = total novo para 2 pessoas (nunca "a partir de");
   - `verifiedAt` = data/hora da cotação em ISO com hora (ex.: `2026-12-22T09:30:00-05:00`) — sem hora não há manifesto e o preço cai para "a reconfirmar";
   - `verifiedSource` = `"Expedia TAAP"` (manter);
   - se o hotel mudou de nome/estrelas/nota, atualizar `hotel.*`;
   - se as datas do pacote mudaram, atualizar `dates.*` e `nights`
     (noites = data de volta − data de ida; conferir a conta — o seed
     trouxe uma divergência: Terra Santa dizia "6 noites" para 5–12/jan,
     que são 7 noites; corrigido para 7, a confirmar no recheck);
   - se o pacote não existe mais naquela tarifa, NÃO apagar o preço velho
     e manter — remover o pacote do array `packages` OU deixá-lo e ele
     cairá sozinho para "a reconfirmar" em 2 dias. Preferir remover com
     uma linha no commit explicando o motivo.
3. **Novos pacotes** — só entram com: destino, datas ISO, noites, hotel
   (nome + estrelas + nota na escala informada), total para 2 pessoas,
   `verifiedAt` = hoje, `verifiedSource` = `"Expedia TAAP"`, e foto real
   do destino (ou `"generic-sunset-wing"` até a arte chegar — nunca foto
   de outro destino). Pacote sem hotel confirmado NÃO entra (ver
   `pending[]` no JSON: Londres aguarda hotel + recheck).
4. **Regenerar os manifestos de preço** — `npx tsx script/gerar-manifestos-preco.ts`
   carimba fonte/data/hash por item (pacotes, Universal, hotéis). Sem
   manifesto válido o preço não aparece (fail-closed, 22/dez/2026);
   trocar preço sem regenerar quebra o hash e derruba o cartão.
5. **Conferir o JSON** — `node -e "JSON.parse(require('fs').readFileSync('client/src/data/packages.json','utf8'))"`
   tem que passar; nenhuma data futura em `verifiedAt`; nenhum preço sem
   `verifiedAt`.
6. **Commit + push na branch de trabalho** — mensagem: `chore(packages): recheck TAAP <data> — <n> pacotes atualizados`.
   O deploy do preview acontece pelo Workers Build; **nada vai para o
   .com sem a aprovação expressa do Michel**.
7. **Conferir o preview** — abrir `/pacotes` no preview, ver se cada cartão
   mostra o preço + "verificado em [data de hoje]". Pacote que aparecer
   como "a reconfirmar" sem motivo é sinal de erro no passo 2.

## Registro 27/dez/2026 — recheck sem hora não vira preço

O recheck TAAP de 27/dez/2026 gravou `verifiedAt` só com a data
(`2026-12-27`, sem hora) e sem manifesto. Resultado correto e
intencional: os cartões nascem "a reconfirmar" (fail-closed) — a
hora da verificação NÃO foi registrada em nenhum lugar, e inventar
`verified_at`/manifesto seria falsificar a procedência. Para o preço
voltar: nova cotação no TAAP registrando data **e hora** em
`verifiedAt` (passo 2) + rodar o gerador de manifestos (passo 4).
Sem os dois, o preço não aparece. É requisito da rotina, não defeito
do cartão.

## Quem faz

Hoje: o Muse, na rotina do drip diário. Depois: o mesmo passo a passo vale
para qualquer pessoa da agência — o arquivo é o contrato, não a memória
de quem cotou.

## Janela de frescor

`MAX_FRESH_HOURS = 36` em `client/src/lib/packages.ts` (regra Banco
Vivo, fail-closed; `verifiedAt` sem hora é lido como 00:00 do dia, ou
seja, verificado hoje exibe até 12:00 de amanhã no relógio do
visitante). O conector (`server/services/connector.ts`) segue a mesma
regra. Nunca afrouxar sem a aprovação do dono.
