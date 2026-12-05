# Disk: novo sistema de bilheteria

Substituto do Disk Sige. Plano completo em [docs/PLANO-NOVO-SISTEMA.md](docs/PLANO-NOVO-SISTEMA.md).

## Estrutura

```
apps/api         API NestJS + Prisma (PostgreSQL)       http://localhost:3000/api
apps/admin       Painel React + Vite + Tailwind          http://localhost:5173
packages/shared  Enums, permissões e formatadores usados no front e no back
docs/            Plano e documentação
```

## Pré-requisitos

- Node.js 22 ou mais novo
- pnpm (`npm i -g pnpm`)
- Um PostgreSQL: o do Docker (`pnpm db:up`, sobe também Redis e MinIO) **ou** um Postgres
  instalado no Windows. Nesse caso crie um banco `disk` e ajuste `DATABASE_URL` em `apps/api/.env`.

## Primeira execução

> No Windows, deixe o projeto num caminho curto (ex.: `C:\dev\disk-novo`). Caminhos muito longos
> passam do limite de 260 caracteres e o `pnpm install` falha ao executar o esbuild.

```powershell
pnpm install
```

```powershell
pnpm --filter @disk/shared build
```

```powershell
pnpm db:up
```

```powershell
pnpm db:migrate
```

```powershell
pnpm db:seed
```

```powershell
pnpm dev
```

O site da loja abre em http://localhost:3001. Abra http://localhost:5173 (painel) e entre com o usuário `admin` e a senha definida em `SEED_ADMIN_SENHA`
(`apps/api/.env`). No primeiro acesso o sistema obriga a trocar essa senha.

O seed cria os perfis **Administrador**, **SAC**, **Bilheteiro** e **Financeiro** e um cliente de teste.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | Sobe API, painel e site juntos |
| `pnpm dev:api` / `pnpm dev:admin` | Sobe só um deles |
| `pnpm build` | Compila tudo |
| `pnpm db:up` / `pnpm db:down` | Liga e desliga Postgres, Redis e MinIO (Docker) |
| `pnpm db:migrate` | Cria ou aplica migrations do Prisma |
| `pnpm db:seed` | Popula dados iniciais |
| `pnpm db:studio` | Abre o Prisma Studio para ver o banco |

## Acesso e segurança

- Toda rota da API exige login, exceto `/api/health` e `/api/auth/login|refresh`.
- **Access token** JWT de 15 min + **refresh token** de 7 dias (`JWT_EXPIRA`, `JWT_REFRESH_EXPIRA`).
  O painel renova o token sozinho.
- Permissões vêm do **perfil** do usuário (`@Permissao('clientes.ver')` nas rotas). Mudança de
  perfil vale no próximo refresh (até 15 min).
- Trocar senha, redefinir senha ou inativar um usuário derruba as sessões abertas dele.
- Senha provisória (usuário novo ou redefinida) obriga troca no próximo login.
- 5 senhas erradas seguidas bloqueiam o login por 15 min (por login + IP).
- Toda criação/alteração de usuário, perfil e cliente, além de login e troca de senha, vai para
  o **log de alterações** (Controle de Acesso > Log), com valor antes e depois.
- Em produção: troque `JWT_SECRET` e `JWT_REFRESH_SECRET` por valores longos e aleatórios.

## Endpoints

| Método e rota | Permissão |
|---|---|
| `GET /api/health`, `GET /api/health/db` | pública |
| `POST /api/auth/login`, `POST /api/auth/refresh` | pública |
| `GET /api/auth/me`, `POST /api/auth/trocar-senha` | logado |
| `GET/POST /api/usuarios`, `GET/PATCH /api/usuarios/:id`, `POST /api/usuarios/:id/redefinir-senha` | `usuarios.gerenciar` |
| `GET/POST /api/perfis`, `PUT /api/perfis/:id`, `GET /api/perfis/permissoes` | `usuarios.gerenciar` |
| `GET /api/auditoria?entidade=&entidadeId=&usuarioId=` | `auditoria.ver` |
| `GET /api/clientes?documento=&codigo=&nome=&email=&telefone=&rg=&status=`, `GET /api/clientes/:id` | `clientes.ver` |
| `POST /api/clientes`, `PATCH /api/clientes/:id`, `POST /api/clientes/:id/comentarios` | `clientes.editar` |
| `PATCH /api/auth/preferencias` (`{ "tema": "CLARO" \| "ESCURO" \| "SISTEMA" }`) | logado |
| `GET /api/<cadastro>?busca=&ativo=&page=&pageSize=`, `GET /api/<cadastro>/:id` | logado |
| `POST /api/<cadastro>`, `PUT /api/<cadastro>/:id` | `cadastros.editar` |

`<cadastro>` = `locais`, `produtores`, `pontos-venda`, `formas-pagamento`, `modos-entrega`, `generos`, `grupos-eventos`, `modalidades`.

| `GET /api/eventos?codigo=&nome=&localId=&cidade=&status=&de=&ate=`, `GET /api/eventos/:id` | `eventos.ver` |
|---|---|
| `POST /api/eventos` (nome, localId, dataShow, grupoId), `PATCH /api/eventos/:id` (parcial, inclui `responsaveis`) | `eventos.editar` |
| `POST /api/eventos/:id/imagens` (multipart `arquivo`, `tipo`), `PATCH`/`DELETE .../imagens/:imagemId`, `PUT .../imagens/ordem` | `eventos.editar` |
| `POST /api/eventos/:id/documentos` (multipart `arquivo`, `nome`, `comentario`), `PATCH .../documentos/:documentoId` | `eventos.editar` |
| `GET /api/eventos/:id/documentos/:documentoId/arquivo` (download) | `eventos.ver`, só equipe interna |
| `GET /api/eventos/:id/responsaveis-disponiveis?produtores=1,2` | `eventos.editar` |
| `GET /api/eventos/:id/log-produtores` | `auditoria.ver` |
| `GET /api/arquivos/publico/...` (imagens do site) | público |
| `GET /api/eventos/:id/estrutura`, `GET /api/eventos/:id/precos?pontoVendaId=` | `eventos.ver` |
| `POST /api/eventos/:id/areas`, `PATCH`/`DELETE .../areas/:areaId` (inclui `precos` e `taxas`), `PUT .../areas/ordem` | `eventos.editar` ou permissão por evento |
| `PUT /api/eventos/:id/venda-rapida` | `eventos.editar` (só equipe interna) |
| `GET /api/caixa/atual`, `POST /api/caixa/abrir\|movimento\|fechar`, `GET /api/caixa`, `GET /api/caixa/:id` | `caixa.operar` (ver caixas dos outros: `financeiro.ver`) |
| `GET /api/bilheteria/eventos?busca=`, `GET /api/bilheteria/eventos/:id`, `POST /api/bilheteria/vender` | `caixa.operar` |
| `GET /api/pedidos` (pesquisa), `GET /api/pedidos/vendedores` | `vendas.ver` (produtor: só eventos com a permissão "Vendas") |
| `GET /api/pedidos/:id`, `POST /api/pedidos/:id/impressao`, `GET /api/pedidos/lote?ids=`, `POST /api/pedidos/impressao-lote` | `vendas.ver` ou o próprio vendedor |
| `POST /api/pedidos/:id/cancelar` (`origem` CLIENTE/EMPRESA, `motivo`) | `vendas.cancelar` (só equipe interna) |
| `GET /api/clientes/:id/pedidos` | `clientes.ver` |

## Clientes (fase 2)

- Painel: **Clientes** pesquisa (filtros ficam na URL) e abre `/clientes/:id`; `/clientes/novo` cadastra.
- Abas do cadastro: Informações (dados + vários endereços, CEP preenche rua/bairro/cidade pelo
  ViaCEP), Preferências (autorizações de contato com data, LGPD), Comentários, Histórico de
  Pedidos (últimos 20, com reimpressão), Cartão Fidelidade (fase 12) e Log.
- `PATCH /api/clientes/:id` aceita edição parcial. Se `enderecos` vier, a lista enviada substitui a
  do cliente (com `id` = atualiza, sem `id` = cria, ausente = remove); sempre fica um principal.
- O sistema padroniza: nome/endereço em maiúsculas, CPF/telefones/CEP só com dígitos, e-mail em
  minúsculas. CPF e e-mail são únicos (409 se repetido).
- Cliente não é apagado: mude o status para Bloqueado ou Inativo.

## Cadastros base (fase 3)

- Painel: **Configuração**, uma aba por cadastro, com busca, filtro de situação e formulário em janela.
- Nada é apagado: desmarcar **Ativo** tira o item das listas de seleção e mantém o histórico.
- Regras: nome único sem diferenciar maiúsculas (pontos de venda, formas de pagamento, modos de
  entrega, gêneros, modalidades); CPF/CNPJ do produtor validado e único; bilheteria do local exige
  o local; modalidade Inteira = 100% do preço, Meia = 50%, Gratuidade = 0%, Promocional entre 1 e 99%;
  cota máxima (lei da meia-entrada: 40%) opcional por modalidade.
- O seed cria os itens vistos no Sige: pontos de venda (Site, SAC, Diskingressos Curitiba), formas de
  pagamento (Dinheiro, Crédito, Débito, PIX), modos de entrega, gêneros e modalidades (Inteira,
  Estudante, Idoso, Professor, PcD, ID Jovem, Criança).

## Eventos (fase 4a)

- Painel: **Eventos** pesquisa por nome, código, local, cidade, status e período; **Novo evento** pede
  nome, local e data e abre o cadastro, que já vem com as modalidades, pontos de venda, formas de pagamento
  e modos de entrega ativos marcados.
- Abas: **Cadastro** (dados, datas, limites, classificação, modalidades, pontos de venda, formas de pagamento
  com data limite), **Informações** (descrição com editor visual + avisos), **Site** (nome amigável,
  vídeo, acesso somente por link, pré-venda, modos de entrega com data limite), **Classificação**
  (gêneros), **Produtores** (principal + secundários) e **Log**. Imagens e Documentação entram na 4b;
  Estrutura e Venda Rápida na fase 5.
- Para colocar **à venda** o evento precisa de início das vendas, uma modalidade habilitada, um ponto de venda,
  uma forma de pagamento e um modo de entrega.

## Imagens, documentação e acesso do produtor (fase 4b)

- **Imagens**: galeria (a principal vai para a vitrine do site) e banners; JPG, PNG, WebP ou GIF até 5 MB.
- **Documentação**: anexos internos (PDF, imagem, Word, Excel, ZIP até 20 MB) com comentário e status
  Pendente / Aprovado / Recusado. Não se apagam.
- **Acesso do produtor**: em Controle de Acesso, crie o usuário com tipo **Produtor**, escolha o produtor
  e o perfil "Produtor". Na aba Produtores do evento, adicione-o como responsável e marque as permissões.
  Ele só enxerga os eventos em que é responsável.
- Em desenvolvimento os arquivos ficam em `apps/api/armazenamento/` (variável `ARMAZENAMENTO_DIR`).

## Estrutura e venda rápida (fase 5a)

- **Estrutura**: árvore de áreas (setor > subárea > lote). Cada área vendável tem quantidade, cor,
  bloqueio, nominal e **preço por modalidade** (com atalho "preencher pela Inteira"). A **taxa de
  conveniência** (valor ou %) e a **comissão** ficam por ponto de venda e valem para as áreas de baixo.
  A **tabela de preços** mostra quanto o cliente paga em cada ponto de venda.
- **Taxa por dentro** (marcada na modalidade): o cliente paga o preço e o produtor recebe o preço menos a taxa.
- **Venda Rápida**: os botões (área + modalidade) da bilheteria, na ordem, com prévia do preço.
- `pnpm test` roda os testes do cálculo de preço.

## Caixa e bilheteria (fase 6)

- **Caixa**: cada operador abre o seu (ponto de venda físico + troco inicial), registra sangria e
  suprimento e fecha informando o dinheiro contado; o sistema mostra o esperado e a diferença.
  Um caixa aberto por usuário.
- **Bilheteria**: escolha o evento, clique na venda rápida ou em qualquer linha da tabela, informe o CPF
  (opcional; obrigatório o titular nas áreas nominais) e as formas de pagamento (pode dividir; troco só
  no dinheiro). A venda é uma transação só: confere estoque (sem vender a mais nem com cliques
  simultâneos), máximo por pedido e por CPF e cota de meia-entrada. Acabou o estoque, o evento vira
  **Esgotado**; voltou estoque (quantidade aumentada, área nova), volta para **Para venda** sozinho.
- **Ingresso**: impressão térmica 80 mm, um por página, com QR assinado (`QR_HMAC_SECRET`) e código.
  A partir da segunda impressão sai "REIMPRESSÃO" e fica no log.

## Pesquisa de vendas (fase 7)

- **Vendas**: os filtros do Sige (código do pedido ou de um ingresso, cliente por nome ou CPF, e-mail,
  pagamento, status do pedido e do pagamento, transação/autorização, evento, vendedor, ponto de venda,
  entrega e período), total dos pagos e **Imprimir selecionados** (até 50 pedidos de uma vez).
- **Detalhe do pedido** (`/vendas/:id`): evento, cliente, valores, itens, pagamentos, ingressos com
  impressões, reimpressão e log.
- **Cancelamento**: pedido inteiro, "pelo cliente" ou "pela empresa", com motivo. Os ingressos deixam de
  valer, a quantidade volta para a área e o evento esgotado volta a "Para venda". Os pagamentos ficam
  estornados e entram como ESTORNO no caixa aberto de quem cancela; devolver dinheiro exige caixa aberto com
  saldo na gaveta. Sem caixa aberto (cartão/PIX), o estorno fica para o financeiro. Ingresso que já passou
  pela portaria impede o cancelamento.

## Loja virtual: API (fase 8a)

- Rotas públicas em `/api/loja`: `GET eventos` (vitrine), `GET eventos/:slug`, `POST conta` (cadastro),
  `POST entrar`, `GET conta`, `GET conta/pedidos`, `GET conta/pedidos/:codigo`, `GET conta/pedidos/:codigo/ingressos.pdf`,
  `POST checkout`, `POST pagamentos/webhook`.
- O checkout segura os lugares por `RESERVA_MINUTOS` (15). PIX: o cliente paga pelo copia e cola; cartão:
  o site manda o token do gateway. Confirmado o pagamento, saem os ingressos e o e-mail com o PDF.
- Desenvolvimento: `PAGAMENTO_GATEWAY=simulado`. Para "pagar" um PIX:
  `POST /api/loja/simulador/<codigoTransacao>` com `{ "status": "PAGO" }`. No cartão, o token `tok_recusado` é recusado.
- Quem já comprou no balcão cria a conta no site com o mesmo CPF e e-mail e passa a ver seus pedidos.

## Site da loja (fase 8b)

- `apps/site`, em Next.js, na porta 3001: vitrine, página do evento, carrinho, entrar/criar conta, checkout
  com PIX (QR e copia e cola, com contagem da reserva) ou cartão, e "Meus ingressos" com QR e PDF.
- Fala com a API por `/api` (repassado para `API_URL`, padrão `http://localhost:3000`). Para outra porta:
  `$env:API_URL='http://localhost:3010'; pnpm --filter @disk/site dev`. Em produção, `next build` e
  `next start` com a mesma `API_URL`.
- Tema claro e escuro, igual ao painel; o QR do ingresso é sempre preto no branco.

## Ticket e portaria (fase 9)

- **Cortesias** (menu Ticket): escolha o evento, as áreas e para quem é. Saem com valor zero, baixam o estoque
  e imprimem com "CORTESIA" no ingresso.
- **Tickets de promotor**: o promotor leva um lote pelo preço da modalidade. Depois, no lote, marque os tickets
  que ele devolveu (voltam para o estoque) e receba o valor dos que ficaram com ele (entra no caixa).
- **Consultar ingresso**: pelo código ou lendo o QR, mostra a situação, o pedido e todas as leituras na portaria.
  Entrada registrada por engano pode ser desfeita (fica no log).
- **Portaria** (`/portaria`, tela cheia, boa no celular): leia o QR com o leitor USB, com a câmera ou digite o
  código. Verde = entrada liberada; vermelho = recusado (já utilizado, cancelado, outro evento, inválido).
  Meia-entrada avisa para conferir o documento. Sem internet: baixe a lista antes; a portaria valida por ela e
  sincroniza sozinha quando a conexão volta.
- Perfil **Portaria**: só a tela de validação. Produtores validam e emitem cortesias/tickets de promotor nos
  eventos em que têm a permissão correspondente.

## Financeiro: borderô, despesas e repasse (fase 10)

- **Menu Financeiro**: cada evento com o líquido dos ingressos, o repasse ao produtor, quanto já foi pago e o saldo.
  No cadastro do evento, o botão **Borderô e despesas** abre a mesma tela.
- **Borderô**: vendas por área e modalidade, por forma de pagamento e por ponto de venda; cortesias, tickets de
  promotor (acertados e em aberto), vendas canceladas e lotação. O demonstrativo é:
  ingressos − descontos = líquido; repasse = líquido − comissão − ISS − custo dos pagamentos − despesas.
  A taxa de conveniência fica com a Disk e não entra no repasse. **Imprimir borderô** gera um A4 para assinar.
- **Configurar borderô**: ISS e custo do crédito, débito e PIX (o custo incide só sobre a parte do produtor).
- **Despesas**: aluguel, ECAD, segurança... (categoria livre, com sugestões). Saem do repasse. Excluir só esconde (o registro fica, com quem excluiu).
- **Fechar borderô**: congela os números e trava despesas e configuração. Não fecha com lote de promotor sem acerto
  nem com pedido do site esperando pagamento. Se algo mudar depois (um cancelamento, por exemplo), a tela avisa;
  **Reabrir** pede um motivo e o fechamento antigo fica no histórico.
- **Repasses**: registre cada pagamento ao produtor (PIX, TED, dinheiro), com comprovante. Antes do fechamento conta
  como adiantamento; depois, não passa do saldo. Repasse lançado errado é cancelado com motivo, nunca apagado.
- Permissões: `financeiro.ver` (ver) e `financeiro.editar` (lançar, configurar, fechar, repassar), que o perfil
  Financeiro tem. O produtor vê o borderô do evento com a permissão **Borderô** do evento, e a lista de despesas só
  com **Ver despesas**; ele não lança nada.
- A fórmula é um padrão inicial: será ajustada quando chegar o modelo impresso do borderô do Sige.

## Hospedagem (Vercel)

Tudo pronto para a Vercel: dois projetos do mesmo repositório (painel com a API e site da loja), banco Neon e
arquivos no Cloudflare R2. Passo a passo e lista de variáveis em [`docs/HOSPEDAGEM.md`](docs/HOSPEDAGEM.md).

## Tema claro e escuro

Cada usuário escolhe no topo da tela: **Claro**, **Escuro** ou **Sistema** (segue o computador ou
celular). A escolha fica salva no cadastro dele e vale em qualquer aparelho. Paleta neutra em cinza
e prata; as cores ficam todas em `apps/admin/src/index.css`.

## Testar a API apontando para outra porta

`pnpm dev:admin` usa a API em `http://localhost:3000`. Para outra porta, defina `API_URL` antes:

```powershell
$env:API_URL='http://localhost:3999'; pnpm dev:admin
```
