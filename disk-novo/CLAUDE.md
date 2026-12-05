# CLAUDE.md

Novo sistema de bilheteria que substitui o Disk Sige (desktop .NET). O plano completo, com
telas levantadas do sistema antigo, modelo de dados e roadmap, está em `docs/PLANO-NOVO-SISTEMA.md`.
Leia-o antes de implementar uma fase nova.

## Stack
- Monorepo pnpm: `apps/api` (NestJS 11 + Prisma 6 + PostgreSQL), `apps/admin` (React 19 + Vite + Tailwind 4 + TanStack Query + React Router 7), `apps/site` (Next.js 16 App Router + Tailwind 4, loja pública na porta 3001), `packages/shared` (TypeScript compilado para CommonJS).
- Infra local via `docker-compose.yml`: Postgres, Redis, MinIO.

## Convenções
- Código, nomes de tabelas, rotas e mensagens em **português** (ex.: `Cliente`, `/clientes`, `pesquisar`).
- Um módulo NestJS por menu do Sige (`clientes`, `eventos`, `vendas`...), com `controller` → `service` → Prisma; DTOs com class-validator.
- Prefixo global da API: `/api`. Listagens sempre paginadas no servidor (`PaginacaoDto`, retorno `{ itens, total, page, pageSize }`).
- Nunca apagar registros de negócio: inativar ou mudar status.
- Valores monetários em **centavos** (`Int`).
- Toda tabela migrada do Sige tem `codigoLegado`.
- Enums usados no front e no back ficam em `packages/shared/src/enums.ts` e devem casar com o `schema.prisma`.
- Depois de mudar `packages/shared`, rode `pnpm --filter @disk/shared build`.
- No front, cada módulo fica em `apps/admin/src/features/<modulo>/` e a rota é registrada em `src/app/menu.ts` e `src/app/router.tsx`.

## Visual: tema claro e escuro (regra do projeto)
- O painel tem **tema claro e escuro, escolhido por cada usuário**: Claro, Escuro ou Sistema (segue
  o computador/celular). A escolha fica em `Usuario.tema` (`PATCH /api/auth/preferencias`) e vale em
  qualquer aparelho; `src/lib/tema.ts` aplica a classe `dark` no `<html>`.
- Paleta **neutra em cinza e prata**, em harmonia nos dois temas. As cores ficam SÓ em
  `apps/admin/src/index.css`, como variáveis com nome de função.
- Nas telas, use **só os nomes do tema**: `bg-fundo`, `bg-superficie`, `bg-realce`, `border` (já usa
  `--borda`), `text-texto`, `text-suave`, `text-fraco`, `bg-primario text-primario-texto`,
  `bg-lateral*`, e para estados `text-perigo`/`bg-perigo-fundo`, `text-sucesso`, `text-aviso`/`bg-aviso-fundo`.
  **Nunca** cores fixas (`bg-white`, `text-slate-500`, `bg-blue-600`...) nem emoji colorido como ícone
  (use SVG com `stroke="currentColor"`). Cor nova = variável nova em `:root` e `.dark`.
- Logo: `<Logo />` (`components/Logo.tsx`) mostra a versão azul no claro e a branca no escuro
  (`public/logo-disk*.png`, recortadas dos originais em alta).
- Confira toda tela nova nos dois temas antes de entregar.

## Acesso e auditoria (fase 1)
- `AuthGuard` global (`src/auth/auth.guard.ts`): toda rota exige JWT. Use `@Publico()` para liberar,
  `@Permissao('chave')` para exigir permissão e `@UsuarioAtual()` para receber o usuário.
- Nova permissão: adicione em `packages/shared/src/permissoes.ts` (`Permissoes` + `PermissoesInfo`);
  ela aparece sozinha na tela de perfis. Dê a permissão ao perfil Administrador no `seed.ts`.
- Toda alteração de dado de negócio chama `AuditoriaService.registrar({ acao, entidade, entidadeId, antes, depois, tx })`
  dentro da mesma transação. O usuário e o IP vêm do contexto da requisição (`src/common/contexto.ts`).
- Nunca devolver `senhaHash`/`versaoToken` na API (use `select`).
- No painel: `api()`/`enviar()` em `src/lib/api.ts` já mandam o token e renovam a sessão;
  `useTemPermissao()` esconde botões; itens do menu têm `permissao`.

## Comandos
- `pnpm test` (testes do cálculo de preço e do borderô em `packages/shared/src/testes/`), `pnpm dev`, `pnpm build`, `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:studio`
- Migration sem terminal interativo (`prisma migrate dev` não roda): crie o banco `disk_shadow`, gere com
  `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma
  --shadow-database-url <url do disk_shadow> --script > prisma/migrations/<AAAAMMDDhhmmss>_<nome>/migration.sql`,
  apague o `disk_shadow` e rode `npx prisma migrate deploy`. O nome da pasta usa a hora **UTC** (`date -u`), como o
  Prisma faz: a ordem das pastas é a ordem de aplicação num banco novo.

## Estado atual
- Fase 0: esqueleto. Fase 1: login JWT com refresh, troca obrigatória de senha provisória,
  bloqueio após 5 erros, usuários, perfis, permissões por rota e menu, log de alterações.
- Fase 2: Clientes completo. API com pesquisa (inclui status), criar, `PATCH` parcial com
  sincronização da lista de endereços, comentários; painel com pesquisa paginada e cadastro com abas
  (`features/clientes/ClienteFormPage.tsx`). Endereços entram no log achatados como `endereco#<id>.<campo>`.
- Cartão fidelidade é aba reservada (fase 12).
- Fase 3: cadastros base no menu **Configuração** (abas Locais, Produtores, Pontos de venda,
  Formas de pagamento, Modos de entrega, Gêneros, Modalidades). API genérica em `src/cadastros/`:
  um `CadastroService` + controller gerado por `criarCadastroController` para cada cadastro; regras
  próprias ficam em `normalizar` no `cadastros.module.ts`. No painel, `features/configuracao/CadastroAba.tsx`
  é genérico e cada cadastro é só configuração em `cadastros.tsx`. Leitura liberada a qualquer logado
  (alimenta listas de seleção); criar/salvar exige `cadastros.editar`. Salvar é `PUT` com o registro inteiro.
- Tema claro/escuro por usuário (ver "Visual").
- Fase 4a: Eventos. API em `src/eventos/`: `POST` cria com nome/local/data e já liga as modalidades,
  pontos de venda, formas de pagamento e modos de entrega ativos; `PATCH` parcial (cada aba manda só
  os seus campos; listas enviadas substituem as atuais). Regras: datas coerentes, slug único,
  "Para venda" exige início das vendas + modalidade habilitada + ponto de venda + forma de pagamento
  + modo de entrega (vale também ao editar evento já à venda), % da modalidade pela regra do tipo
  (`erroPercentualModalidade` em shared), descrição HTML higienizada com `sanitize-html`.
  Log legível: listas viram texto ("PIX (até 18/12/2026, 23:59)") e modalidades `modalidade <nome>.<campo>`.
  Painel: `features/eventos/` (pesquisa + `/eventos/:id/:aba`), editor visual Tiptap em
  `components/EditorTexto.tsx`, log genérico em `components/LogEntidade.tsx`.
- Grupos de eventos são um cadastro base (Configuração).
- Fase 4b: Imagens (galeria com principal + banners, ordem), Documentação (anexos com status,
  nunca apagados), responsáveis do produtor com as 23 permissões por evento (`PermissoesEvento` em
  shared, gravadas em `EventoResponsavel.permissoes`) e Log Produtores.
- Arquivos: `src/armazenamento/` (pasta local `apps/api/armazenamento/`, fora do git; trocar por S3/R2
  antes de hospedar). Chave `publico/...` = servida sem login em `/api/arquivos/...`; `privado/...` = só
  por rota com permissão, sempre como download. O tipo é conferido pelos bytes (`tipos-arquivo.ts`),
  nunca pela extensão. Upload: `FileInterceptor('arquivo')` + `enviarArquivo()`/`baixar()` no painel.
- Usuário do produtor (regra 9): `Usuario.tipo = PRODUTOR` + `produtorId` (vai no token como
  `tipoUsuario`). Ele só vê os eventos em que é responsável (`EventosService.ver/pesquisar`), não vê
  observações internas nem documentação e não altera o evento (`exigirInterno()`). Ao criar funções da
  fase 5 em diante, confira a permissão por evento dele. Perfil sugerido no seed: "Produtor".
- Fase 5a: Estrutura. API em `src/estrutura/` (rotas `/api/eventos/:id/estrutura|areas|precos|venda-rapida`).
  Árvore de até 3 níveis; só a área sem subáreas (folha) tem quantidade, preço e é vendida; a de cima soma.
  Preço por modalidade em `AreaPreco` (centavos); taxa e comissão por ponto de venda em `AreaTaxa`
  (VALOR em centavos ou PERCENTUAL em centésimos de %), herdada da área de cima mais próxima.
  O cálculo fica SÓ em `calcularPreco()` (`packages/shared/src/preco.ts`, com testes): use-o no PDV,
  no site e no borderô. Mudar a quantidade inicial aplica a diferença no disponível (nunca abaixo do vendido).
  Produtor responsável edita áreas/preços com as permissões por evento `editar-areas`/`editar-precos`
  (`EventosService.exigirNoEvento`); taxas e venda rápida só a equipe interna. "Para venda" agora exige
  uma área com quantidade e preço. Log: `area #<id>.<campo>`, `area #<id>.preco <modalidade>`, `vendaRapida`.
- Fase 6: Caixa e Bilheteria. API em `src/caixa/` e `src/vendas/`. `VendasService.vender` faz tudo numa
  transação: `SELECT ... FOR UPDATE` no evento, baixa de estoque condicional (`updateMany` com
  `quantidadeDisponivel >= n`), limites por pedido/CPF, cota de meia (`percentualMaximo` da modalidade sobre a
  capacidade), titulares nas áreas nominais, pagamentos somando o total exato (troco só em dinheiro),
  movimento VENDA no caixa e status Esgotado. `EstruturaService.reabrirSeEsgotado(tx, eventoId)` devolve o
  evento para Para venda quando volta estoque: chame-o também no cancelamento (fase 7).
  Valores de cada item ficam congelados no `PedidoItem`. QR = `DI1.<codigo>.<hmac16>` (`vendas/codigos.ts`).
  Painel: `features/caixa`, `features/bilheteria` e `/imprimir/pedido/:id` (fora do layout; o CSS do papel
  `.papel-ingresso` é a única exceção à regra das cores do tema: preto no branco sempre).
- Pendente da fase 5: 5b (lugar marcado: fileiras/lugares por área e mapa).
- Fase 7: Pesquisa de vendas (`GET /api/pedidos`, filtros em `PesquisarPedidosDto`), detalhe `/vendas/:id`,
  cancelamento (`VendasService.cancelar`: trava evento e pedido nessa ordem, devolve estoque, ingressos
  CANCELADO, pagamentos ESTORNADO + movimento ESTORNO no caixa aberto de quem cancela, `reabrirSeEsgotado`)
  e impressão em lote (`/imprimir/pedidos?ids=`). Produtor: só eventos onde é responsável com a flag `vendas`;
  não cancela. O perfil "Produtor" do seed agora tem `vendas.ver`.
- Núcleo da venda (balcão e site) em `VendasService`: `eventoVendavel`, `reservarItens` (preço, limites, cota,
  baixa de estoque), `emitirIngressos`, `marcarSeEsgotou`, `devolverEstoque`. Não duplique essas regras.
- Fase 8a: API da loja em `src/loja/` (`/api/loja/...`, tudo `@Publico()`): vitrine pelo ponto ONLINE
  (`VitrineService`, sem expor o estoque exato), conta do cliente (`ClienteAuthService`, token com
  `JWT_CLIENTE_SECRET`, que não vale na API interna; `ClienteGuard` + `@ClienteAtual()`), checkout
  (`CheckoutService`): pedido AGUARDANDO_PAGAMENTO com `expiraEm` (estoque já baixado, titulares em
  `PedidoItem.titulares`), cobrança no `Gateway` (`src/pagamentos/`, hoje só `GatewaySimulado`), confirmação
  idempotente por webhook assinado ou cartão aprovado (só aí nascem os ingressos e sai o e-mail com PDF,
  `loja/ingresso-pdf.ts`), expiração a cada minuto (status EXPIRADO, estoque de volta). Pagamento depois de
  expirar tenta pegar os lugares de novo; sem lugar fica `PAGO_SEM_LUGAR` no log para estorno.
  Cancelar no painel um pedido do site pede o estorno ao gateway. E-mail: `src/email/` (sem `SMTP_URL`, grava
  .eml em `armazenamento/emails/`).
- Pendente para produção: escolher e integrar o gateway real (classe nova que estende `Gateway`).
- Fase 8b: site público em `apps/site` (Next.js 16, porta 3001). `next.config.ts` repassa `/api/*` para
  `API_URL` (padrão `http://localhost:3000`; vale no build, então rode o build com a mesma `API_URL`).
  Páginas: `/` (vitrine com busca, cidade e gênero), `/evento/[slug]` (SSR com metadados para SEO + escolha de
  ingressos), `/entrar` (login/cadastro, `?voltar=`), `/checkout` (titulares das áreas nominais, entrega,
  PIX ou cartão), `/conta` e `/conta/pedidos/[codigo]` (QR do PIX com contagem regressiva e consulta a cada 4 s,
  ingressos com QR e PDF). Busca no servidor por `src/lib/api.ts` (`server-only`); no navegador,
  `src/lib/cliente.ts` guarda sessão e carrinho no localStorage (`disk.site.sessao`, `disk.site.carrinho`).
  Mesmo tema do painel (tokens copiados em `src/app/globals.css`, escolha em `disk.site.tema`); o QR do
  ingresso (`.qr-ingresso`) é sempre preto no branco. No dev, o cartão manda `tok_<4 últimos dígitos>`.
- Fase 9: menu Ticket em `src/ingressos/` (`/api/ticket/...` e `/api/portaria/...`). `Pedido.tipo` = VENDA |
  CORTESIA | PROMOTOR (+ `destinatario`). Cortesia: sai como Inteira com valor zero, status PAGO, baixa estoque
  (pode sair de área bloqueada e de evento em rascunho). Promotor: lote consignado pelo preço da modalidade, sem
  taxa, status AGUARDANDO_PAGAMENTO **sem** `expiraEm` (a expiração do site não pega); os tickets já valem na
  portaria e podem ser impressos; `devolver` cancela os que sobraram e recalcula o lote (todos devolvidos =
  cancelado); `receber` faz o acerto (equipe: no caixa aberto; produtor com a flag: sem caixa). Permissões:
  `ticket.cortesia`, `ticket.promotor`, `ticket.validar` (perfil "Portaria" só com esta); produtor precisa da
  permissão no perfil **e** da flag no evento (`imprimir-cortesias`, `*-tickets-promotor`, `validacao`).
  `VendasService.garantirAcessoPedido` libera cortesia/promotor para quem tem a permissão do Ticket.
  Pesquisa de vendas mostra só VENDA, a não ser com `tipo=` ou buscando por código.
- Portaria (`ValidacaoService`): confere a assinatura do QR (`DI1.<código>.<assinatura>`) ou aceita o código
  digitado; marca UTILIZADO com `updateMany where status=VALIDO` (uso único mesmo com leituras simultâneas);
  toda leitura vira `LeituraPortaria` (resultado LIBERADO, JA_UTILIZADO, CANCELADO, OUTRO_EVENTO, NAO_PAGO,
  INVALIDO). Offline: o aparelho baixa `/portaria/:id/offline`, valida pela lista (localStorage) e manda as
  leituras em `/sincronizar`, aplicadas pela hora do aparelho (a mais antiga vale). Desfazer entrada: só equipe
  interna, fica no log. No painel, `/portaria` abre em tela cheia (fora do `Layout`, item de menu com
  `telaCheia`), com leitor USB (campo sempre em foco), câmera (`jsqr`) e bipe.
- Fase 10: Financeiro em `src/financeiro/` (`/api/financeiro/...`). A fórmula do borderô fica SÓ em
  `calcularBordero()` (`packages/shared/src/bordero.ts`, com testes): ingressos sem a conveniência (taxa por dentro sai
  do preço) − descontos = líquido; repasse = líquido − comissão − ISS − custo dos pagamentos (crédito/débito/PIX, só
  sobre a parte do produtor: proporção líquido ÷ recebido) − despesas. Vendas efetivas = pedidos PAGOS de VENDA +
  PROMOTOR acertado; cortesias, promotor em aberto e cancelados aparecem à parte. `BorderoConfig` (percentuais em
  centésimos de %), `Despesa`, `FechamentoFinanceiro` (guarda o borderô em `dados`; um ATIVO por evento, índice
  parcial na migration; reabrir = REABERTO com motivo), `Despesa.excluidaEm` (excluir só marca) e `Repasse` (cancelar, nunca apagar; com fechamento não passa
  do saldo). Despesas e configuração só mudam com o borderô aberto (`travarAberto`: `FOR UPDATE` no evento). Fechar
  exige nenhum pedido AGUARDANDO_PAGAMENTO. Fechado: a tela mostra os números congelados e avisa se o cálculo de
  hoje diverge. Permissões `financeiro.ver`/`financeiro.editar`; produtor só lê, com as flags `bordero` e
  `ver-despesas` (sem ela recebe a lista de despesas vazia, só o total). Painel: `features/financeiro/` e
  `/imprimir/bordero/:id` (A4, `.papel-bordero` preto no branco; usa `@page bordero` nomeada para não mudar o
  `@page` de 80 mm do ingresso). Fórmula e layout são o padrão inicial, a ajustar com o borderô do Sige.
- Próximo: fase 11 (relatórios).
- Hospedagem: **Vercel** (passo a passo em `docs/HOSPEDAGEM.md`). Projeto 1 = `disk-novo/` (painel estático +
  API na função `api/index.js`, que carrega `apps/api/dist/serverless.js`; `vercel.json` na raiz). Projeto 2 =
  `apps/site` (`apps/site/vercel.json`, `API_URL` = domínio do projeto 1). `scripts/pos-instalacao.js` (postinstall da
  raiz) compila o shared e, com `PREPARAR_API=1`, a API; `scripts/migrar.js` aplica as migrations no build pela
  conexão direta. A configuração da API fica em `src/configurar.ts` (`criarApp()`), usada por `main.ts` e
  `serverless.ts`: mudanças de bootstrap vão lá. Com `VERCEL=1`: sem `setInterval` (expiração por
  `/api/loja/tarefas/expirar` com `CRON_SECRET` e `CheckoutService.expirarSeHora()` no checkout/pedido/evento),
  `trust proxy`, e-mail sem SMTP só loga. Arquivos: `ARMAZENAMENTO=s3` (R2/S3/MinIO, bucket privado) ou `local`.
  Gateway simulado em produção só com `PAGAMENTO_SIMULADO_LIBERADO=1` (ambiente de testes).
  Teste local da função: servir `api/index.js` num `http.createServer` com `VERCEL=1`.
