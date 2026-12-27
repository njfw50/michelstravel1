# Compliance — lacunas jurídicas aplicadas (20/dez/2026)

Pesquisa informativa, não parecer de advogado. Cobrança real desligada;
nada aqui autoriza venda real sem os gates e decisões do presidente.

## Aplicado em código (fail-closed, atrás de gate)
- Seller of travel por estado de residência: WA/MD bloqueados até
  registro/cobertura; CA/FL/HI só com cobertura Cruise Brothers
  confirmada (`SELLER_COVERAGE_CONFIRMED_STATES`); número CST/ST só
  de env com número real (`SELLER_REGISTRATION_NUMBERS`), nunca inventado.
- DOT/FTC: preço total = tarifa + impostos + taxa itemizada por
  passageiro, validado; bagagem divulgada; 24h só onde a companhia
  der e reserva 7+ dias; reembolso forma original 7 dias úteis
  cartão / 20 outros; rota B dever da agência.
- Aceite E-SIGN/UETA: hash SHA-256 do texto, versão dos termos,
  timestamp, IP/user-agent, valor/método, cópia ao cliente,
  retenção 5 anos (`payment_acceptances`).
- BNPL: copy "sem juros se pago em dia" PT/EN/ES, late fee/crédito
  visíveis; parcelamento só EUA, fora integral USD.
- NJ CFA: "grátis" só com condição ao lado, validado.

## PCI SAQ A (anual, responsabilidade nossa)
- [ ] Formulário de pagamento hospedado (Stripe Elements/DuffelCardForm);
      dado de cartão nunca toca nosso servidor.
- [ ] Página de pagamento sem script de terceiros desnecessário
      (index.html hoje: só JSON-LD + bundle próprio).
- [ ] Preencher SAQ A anual e atestar; inventário de scripts da
      página de pagamento revisado a cada mudança.

## Privacidade / acessibilidade / marketing
- Política de privacidade honesta PT/EN/ES; direitos LGPD/GDPR/NJDPA
  e opt-out onde aplicável — texto final é do Marcos, revisão jurídica
  pendente de aprovação do presidente.
- Checkout WCAG 2.1 AA: foco visível, contraste, labels, alvo 44px+.
- TCPA/CAN-SPAM: cadastro→disparo SEGURADO até consentimento prévio
  expresso (SMS) e opt-out funcional + endereço físico (e-mail).

## Só com decisão do presidente / advogado / registro pago
1. Advogado de travel law antes da primeira venda real.
2. Registrar WA/MD ou manter bloqueio; confirmar por escrito o
   alcance da Cruise Brothers sobre venda online em nome próprio.
3. Abrir rota B (Stripe total) e quem absorve custo BNPL ~6%.
4. Retenção do aceite: 5 anos codificado, palavra final dele.
5. Ligar métodos no Dashboard Stripe e aprovar pedido à Duffel.
