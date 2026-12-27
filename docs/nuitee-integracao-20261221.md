# Integração Nuitee completa — preview 21/dez/2026 (Igor, APIs)

Ordem do presidente 21/dez/2026 21:48 EST. Só preview, atrás do gate do
registro de provedores. Sem chave no cofre nada chama a Nuitee (fail-closed);
teste nunca cobra real; produção só com interruptor + prod_ + ordem dele.

## Integrado no preview
- Voo: rates → verify → prebooks → Stripe SDK do cliente (MoR) → bookings;
  pós-venda GET booking, quote de cancelamento, cancel (202 = pendente).
- Hotel: rates c/ margin do painel (8,5%, prevalece s/ padrão dashboard;
  dashboard Stays também 8,5%) → prebook usePaymentSdk → book;
  pós-venda GET/PUT bookings/{id}. Preço sem margem dupla.
- Experiências: GET tours/detail/availability → booking-options →
  prebooks (usePaymentSdk:true, nunca CREDIT sem ordem) → bookings →
  GET booking (voucher), cancel-preview, cancel. Dashboard Experiences
  markup 0% de propósito; margem do painel entra 1x no preço embutido.
- Webhook receiver pronto: POST /api/webhooks/nuitee (raw body em
  server/index.ts, antes do express.json). Auth oficial: Authentication
  Token do dashboard no header `authorization` = secret
  NUITEE_WEBHOOK_SECRET. Assinatura opcional SHA-512
  (rawBody+secret+timestamp) = NUITEE_WEBHOOK_SIGNING_SECRET, habilitada
  pelo suporte Nuitee por endpoint. Sem segredo: 401 fail-closed.
  Dedupe por event_id; log só ids/status, nunca payload/PII.
  Eventos p/ assinar: booking.book, booking.cancel,
  booking.book.hotelConfirmationNumber, booking.checkinInstruction,
  booking.prebook_error, booking.book_error, flight.book.confirmed,
  flight.book.cancelled. (booking.prebook = ruído, não assinar.)
- Painel: verticais + nota dashboard (Stays 8,5% / Flights+Experiences 0%)
  + path do webhook; status admin expõe gate/verticais/webhook configurado.
- APIs externas: fila única, cache busca 60s, backoff 429/5xx.

## Depende do presidente / terceiros
1. Copiar chave sand_ do dashboard direto p/ secret NUITEE_SANDBOX_API_KEY
   (tela de segredo, nunca chat). Depois ligar interruptor Nuitee no
   painel (modo teste) e provar sandbox voo+hotel+experiência na tela dele.
2. Cadastrar endpoint no dashboard (Developer tools → Webhooks):
   https://michelstravel.com/api/webhooks/nuitee — só depois do lote
   aprovado em produção; no preview, usar a URL do preview. Definir
   Authentication Token e guardar o mesmo valor em NUITEE_WEBHOOK_SECRET;
   pedir assinatura ao suporte (opcional, recomendado produção).
3. Confirmações contratuais Nuitee: payout/reversão margem, taxa emissão
   sai da margem ou soma, câmbio EUR→USD, preço experiência já traz
   comissão?, critérios prod_. Rascunho pronto; envio só com palavra dele.
4. Revisão visual dele + ordem de envio do lote agrupado. Cobrança real
   continua desligada; gates jurídicos antes da 1ª venda real.
