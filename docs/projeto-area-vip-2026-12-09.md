# Projeto Área VIP — Michel's Travel (v0.1, 2026-12-09)

Ordem do Michel: lançar primeiro o PROJETO. Nada no site, nada publicado, até ele aprovar o plano.

## Ideia
Cliente VIP tem a viagem inteira combinada e assistida: voo, hotel, traslado, sala VIP,
assistência no aeroporto, informações em tempo real e um canal direto — tudo num lugar só,
operado por um dot do setor VIP com botão liga/desliga para o Michel assumir humanamente.

## O que o cliente VIP recebe
1. Combinação completa da viagem (voo + hotel + traslado + passeios Viator), montada pela agência.
2. Assistência no aeroporto: pedido de wheelchair/assistência à companhia, fast track quando existir,
   acesso a sala VIP (parceiros tipo Priority Pass / lounge avulso) — só o que for real e confirmável.
3. Informações vivas: status do voo, portão, atraso, conexão, clima no destino, documentos necessários.
4. Canal direto prioritário com a agência (resposta rápida, humano ou dot identificado).
5. Documentos organizados: passaporte, visto, seguro viagem, vouchers — com lembretes de vencimento.
6. Pós-viagem: recibo, milhas, avaliação e próxima viagem sugerida.

## Estrutura (setores, intercalação)
- Setor VIP novo no plano de setores (versionado), com dot próprio e liga/desliga na tela.
- Botões do VIP chamam respostas de outros setores já reformados (vendas, sênior, pacotes,
  monitoramento) sem o cliente perceber a costura — intercalação de produto.
- Painel do Michel: fila VIP, SLA, dono humano/dot, log de atividade, indicadores honestos.

## Regras
- Nada prometido sem fonte/parceiro real; campo sem fonte = "confirmar".
- Preço só verificado (TAAP/cbagenttools; lounge/assistência só com parceiro confirmado).
- IA assiste e rascunha; fechar, reservar e cobrar é do Michel / fluxo online.
- WhatsApp só nos contatos, nunca no processo de venda.
- Ritmo devagar, cognitivo, tradição do projeto (Código Canônico); cada fase no preview.

## Fases propostas
1. Projeto aprovado (este documento) → 2. Desenho da área VIP no preview →
3. Dot VIP + liga/desliga → 4. Parceiros de lounge/assistência confirmados →
5. Lançamento para clientes selecionados → 6. Versão desnominada junto do plano definitivo.

## Decisões do Michel pendentes
- Preço/assinatura VIP ou benefício por compra? Quem entra (convite, gasto mínimo, assinatura)?
- Nome da área VIP. Parceiros de sala VIP a investigar (Lucas).
