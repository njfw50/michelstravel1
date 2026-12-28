# Checklist de produção — lote preview 21/dez/2026 (interno, não é página do cliente)

Estado: branch `estilo-unico-jornada-20261221`, preview apenas. Produção segue em modo teste,
cobrança real desligada. Nada sobe sem revisão visual do presidente na tela dele e ordem de envio.
Deploy, quando aprovado: lote único agrupado, imagem base limpa, um deploy por vez, rollback nomeado.

## Pronto no preview
- Registro extensível de provedores (Duffel fica com interruptor; Nuitee atrás de gate;
  cadastrar outra companhia pelo painel; teste/produção por provedor; tarifas editáveis × bloqueadas).
- Cliente Nuitee voo (rates→verify→prebook→book) e hotel (rates c/ margin→prebook→book),
  pagamento do cliente no Stripe SDK da Nuitee (merchant of record), preço embutido num número só,
  hotel sem margem dupla, webhook fail-closed, fila única/cache 60s/backoff.
- Conta Nuitee michelstravelus@gmail.com: setup 4/4, comissão Stays 8,5% no dashboard.
- Migração `migrations/add_provider_registry.sql` idempotente; aplica sozinha no boot
  (`runAppMigrations`, migrations copiadas na imagem) — entra no lote aprovado, sem passo manual.
- Lote 3 (confirmação/e-mail transacional/Minha Reservas) e Lote 4 (MIA/sênior) e defeitos
  da vigia: ver commit do lote e relatório ao presidente.

## Depende do presidente
1. Copiar a chave `sand_` do dashboard Nuitee direto para o secret `NUITEE_SANDBOX_API_KEY`
   (tela de segredo, nunca por chat). Só então ligar o interruptor Nuitee no painel e provar
   busca→prebook→confirmação sandbox voo+hotel na tela dele.
2. Revisão visual do preview página por página na tela dele (celular e computador).
3. Ordem expressa de envio do lote agrupado para produção (modo teste continua).
4. SMTP transacional: credenciais no cofre para o e-mail de confirmação sair de verdade
   (sem isso o gate segura e registra pendência, não finge envio).
5. `ADMIN_PASSWORD_HASH` no Cloudflare e apagar `ADMIN_PASSWORD` (passo dele na tela de segredo).

## Depende de terceiros / confirmações
- Nuitee contratual: payout/reversão da margem, taxa de emissão sai da margem ou soma,
  câmbio EUR→USD, assinatura/formato do webhook, critérios da chave de produção (prod_).
  Rascunho pronto em ~/workspace/proactivity/nuitee-confirmacoes-contratuais-2026-12-21.md;
  envio só com a palavra dele.
- Duffel: reconsideração do cartão do cliente enviada 21/dez, resposta vigiada (sem saldo, ordem dele).
- Expedia Rapid: aplicação enviada 21/dez, retorno vigiado em contato@michelstravel.com.

## Gates antes de cobrança real (nada disso ligado)
- Prova sandbox ponta a ponta na tela dele + teste total de fluxo busca→bilhete.
- Jurídico: WA/MD bloqueados p/ venda online até registro/cobertura; CA/FL/HI só com cobertura
  Cruise Brothers confirmada; palavra dele/advogado antes da 1ª venda real.
- Apagar endpoint manual antigo de teste no Stripe; repetir prova de webhook com aba fechada.
- Textos finais do Marcos e parecer do Léo nos itens deles.
