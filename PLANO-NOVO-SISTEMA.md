# Novo sistema de bilheteria: plano completo

> Substitui o **Disk Sige v1.14.17** (aplicativo desktop Windows em .NET/WPF).
> Este documento foi montado a partir do vídeo do sistema atual e serve de guia para construir tudo do zero no VS Code.

---

## 1. O que o sistema atual faz (levantado do vídeo)

### Menu principal do Sige
`Clientes · Caixa · Vendas · Ticket · Eventos · Ecommerce · Estoque · Entregas · Cartão · Financeiro · Ocorrências · Mensagens · Banco de Imagens · Configuração · Relatórios · Controle de Acesso · Janelas · Ajuda`

### Telas vistas em detalhe

| Tela | O que tem |
|---|---|
| **Login** | Login + senha |
| **Procurar Clientes** | Filtros: Documento (CPF), Código, Nome, E-mail, Telefone, RG. Grade: código, nome, e-mail, RG, CPF, telefone, celular, status, botões editar e excluir |
| **Cadastro de Cliente** | Abas **Informações** (código, status, nome, CPF, nascimento, e-mail, RG, telefone residencial, celular, **vários endereços**: rua, número, complemento, bairro, cidade, UF, CEP, referência), **Cartão Fidelidade**, **Preferências**, **Comentários**, **Histórico de Pedidos** (últimos 20). Também mostra a data de cadastro e a origem ("Registered via WebSite") |
| **Pesquisa de Vendas** | Filtros: código, cliente, e-mail, pagamento, entrega, produto/cartão, status do pedido, código do evento, vendedor, ponto de venda, status do pagamento, código da transação, período. Grade com seleção múltipla e **Imprimir Selecionados** |
| **Procurar Evento** | Filtros: nome, local, status, código, cidade, período. Grade: código, nome, data, local, status, editar, visualizar |
| **Evento: Cadastro** | Status, grupo, forma de venda, início e fim das vendas, previsão do show, abertura da casa (data e hora), total e livres de ingressos, máximo de ingressos (total e por cartão), classificação etária, impressão pelo sistema, layout de impressão (ex.: Bematech). **Modalidades** (Criança, Estudante, Idoso, Professor, PcD, ID Jovem etc.: tipo, % máximo, taxa por dentro, habilitada, agendar bloqueio). **Pontos de venda** (Site, SAC, lojas físicas, o próprio local). **Formas de pagamento** com data limite (Dinheiro, Crédito, Débito, PIX) |
| **Evento: Imagens** | Imagem principal + galeria |
| **Evento: Informações** | Descrição (HTML), observações internas, aviso de venda, políticas de entrega, aviso de borderô, promoções 1 e 2 |
| **Evento: Site** | Nome amigável (slug), código de vídeo, banners, ícones (aviso de compra, idade, entregas, formas de pagamento), **acesso somente por link**, modos de entrega com data limite (ex.: "Impresso em casa"), **pré-venda** (máscara e banner) |
| **Evento: Classificação** | Gêneros (Rock, Sertanejo, Teatro, Stand-up, Infantil etc.) |
| **Evento: Produtores** | Produtor principal + secundários. **Responsáveis com permissões por evento**: agendamentos, borderô, vendas, validação, editar produtor, relatórios (cortesia, cancelado, vendas, diário, por forma de pagamento, reservados, tickets de promotor, fechamento financeiro, por vendedor, por cliente), ver despesas, editar preços, editar áreas, comparar eventos, imprimir/receber/cancelar tickets de promotor, imprimir cortesias |
| **Evento: Documentação** | Arquivos anexados (nome, comentário, status) |
| **Evento: Log Produtores** | O que cada produtor fez e quando |
| **Evento: Estrutura** | **Árvore de áreas** (setor > subárea/lote), layout gerado (mapa), por área: descrição, bloquear, venda rápida, nominal, quantidade inicial e disponível, cor, **preço por modalidade**, **taxa e comissão por ponto de venda** |
| **Evento: Venda Rápida** | Ordem e itens (área + modalidade) dos botões de venda rápida da bilheteria |
| **Evento: Agendamentos** | Bloqueio ou liberação de áreas e modalidades **em data e hora definidas** ou **quando outra área zerar** (virada de lote automática) + log |
| **Evento: Log** | Auditoria campo a campo (data, usuário, ação, valor) |
| **Botões do evento** | Configurar Borderô, Borderô, Despesas |

### Problemas visíveis do sistema atual (a resolver no novo)
- Desktop Windows: precisa de instalação e não funciona no celular.
- Telas lentas ("Aguarde o término da execução..." em quase toda aba).
- Descrição do evento guardada como HTML com entidades (`&ccedil;`): precisa de um editor visual.
- Log mostra nomes técnicos (`Disk.Models.Sale.Modality[]`) em vez do que mudou.
- Menus que não aparecem abertos no vídeo (**Caixa, Ticket, Ecommerce, Estoque, Entregas, Cartão, Financeiro, Ocorrências, Mensagens, Relatórios, Configuração, Controle de Acesso**) precisam ser levantados: ver a seção 10.

---

## 2. Arquitetura recomendada

**Sistema web** (abre no navegador, em qualquer computador ou celular), com uma única API servindo o painel interno, a bilheteria (PDV), o site de vendas e o app de validação na portaria.

```
┌───────────────┐  ┌───────────────┐  ┌──────────────┐  ┌──────────────┐
│ Painel admin  │  │ PDV/Bilheteria│  │ Site/Loja    │  │ App validação│
│ (React)       │  │ (React)       │  │ (Next.js)    │  │ (PWA/QR)     │
└──────┬────────┘  └──────┬────────┘  └──────┬───────┘  └──────┬───────┘
       └──────────────────┴────────┬─────────┴─────────────────┘
                                   ▼
                      ┌─────────────────────────┐
                      │ API (Node + NestJS)     │──► Gateway de pagamento (PIX/cartão)
                      │ Auth · RBAC · Auditoria │──► E-mail / WhatsApp
                      └──┬──────────┬────────┬──┘
                         ▼          ▼        ▼
                   PostgreSQL     Redis    Armazenamento de arquivos (S3)
                   (dados)     (filas, travas  (imagens, documentos,
                               de ingresso)     PDFs dos ingressos)
```

### Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Linguagem | **TypeScript** em tudo | Um idioma só no front e no back; você já trabalha com React + Node |
| Front (painel + PDV) | **React + Vite**, **TanStack Query**, **React Router**, **shadcn/ui + Tailwind**, **React Hook Form + Zod** | Rápido, telas de formulário e grade em abundância |
| Site de vendas | **Next.js** | SEO para as páginas de evento (`/evento/experiencia-musica-e-natureza`) |
| API | **NestJS** | Módulos bem separados (um por menu do Sige), injeção de dependência, guards de permissão |
| Banco | **PostgreSQL** + **Prisma** | Relacional, transações fortes (venda de ingresso não pode vender a mais) |
| Cache e filas | **Redis** + **BullMQ** | Travar ingresso no carrinho, agendamentos (virada de lote), envio de e-mail |
| Arquivos | S3 ou compatível (Cloudflare R2, MinIO local) | Imagens, banners, documentos, PDFs |
| Auth | JWT (access + refresh) + bcrypt/argon2 | Usuários internos, produtores e clientes do site |
| Impressão de ingresso | PDF (ex.: `pdfmake`) + impressão térmica ESC/POS (Bematech) via agente local ou QZ Tray | Substitui o "layout de impressão" atual |
| Infra local | **Docker Compose** (Postgres, Redis, MinIO) | Sobe tudo com um comando |
| Testes | Vitest/Jest + Supertest + Playwright | Venda e pagamento precisam de teste |

---

## 3. Estrutura de pastas (monorepo)

```
disk-novo/
├─ apps/
│  ├─ api/                    # NestJS
│  │  ├─ src/
│  │  │  ├─ main.ts
│  │  │  ├─ app.module.ts
│  │  │  ├─ common/           # guards, decorators, filtros, paginação, auditoria
│  │  │  ├─ auth/
│  │  │  ├─ usuarios/         # Controle de Acesso
│  │  │  ├─ clientes/
│  │  │  ├─ locais/
│  │  │  ├─ produtores/
│  │  │  ├─ eventos/          # cadastro, imagens, informações, site, classificação
│  │  │  ├─ estrutura/        # áreas, preços, taxas, mapa
│  │  │  ├─ modalidades/
│  │  │  ├─ pontos-venda/
│  │  │  ├─ agendamentos/     # jobs BullMQ
│  │  │  ├─ vendas/           # pedidos, itens, cancelamento
│  │  │  ├─ pagamentos/       # gateway, PIX, conciliação
│  │  │  ├─ ingressos/        # Ticket: emissão, QR, validação, cortesia, promotor
│  │  │  ├─ caixa/
│  │  │  ├─ entregas/
│  │  │  ├─ estoque/
│  │  │  ├─ cartao/           # cartão fidelidade / cartão-ingresso
│  │  │  ├─ financeiro/       # borderô, despesas, repasse
│  │  │  ├─ ocorrencias/
│  │  │  ├─ mensagens/
│  │  │  ├─ arquivos/         # Banco de Imagens + documentos
│  │  │  ├─ relatorios/
│  │  │  └─ configuracao/
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  ├─ migrations/
│  │  │  └─ seed.ts
│  │  └─ test/
│  ├─ admin/                  # React + Vite (painel interno + PDV)
│  │  └─ src/
│  │     ├─ app/              # rotas, layout, menu lateral
│  │     ├─ components/       # DataTable, FormField, Modal, Abas...
│  │     ├─ features/
│  │     │  ├─ clientes/      # ClientesListPage, ClienteFormPage, abas
│  │     │  ├─ eventos/       # EventoListPage, EventoFormPage, abas/*
│  │     │  ├─ vendas/
│  │     │  ├─ pdv/           # tela de bilheteria com venda rápida
│  │     │  └─ ...
│  │     ├─ lib/              # api client, auth, formatadores (CPF, moeda, data)
│  │     └─ hooks/
│  ├─ site/                   # Next.js: loja pública
│  └─ validador/              # PWA leitor de QR na portaria (pode ficar para depois)
├─ packages/
│  ├─ shared/                 # tipos, enums, schemas Zod usados no front e no back
│  └─ ui/                     # componentes compartilhados (opcional)
├─ docker-compose.yml
├─ package.json               # workspaces (pnpm)
├─ pnpm-workspace.yaml
├─ .env.example
└─ README.md
```

---

## 4. Modelo de dados (entidades principais)

> Nomes em português para casar com o vocabulário da equipe. Todas as tabelas têm `id`, `criadoEm` e `atualizadoEm`; as principais também guardam `codigoLegado` para a migração (seção 8).

### Acesso
- **Usuario**: nome, login, e-mail, senhaHash, ativo, tipo (`INTERNO | PRODUTOR`), perfilId
- **Perfil**: nome (Admin, SAC, Bilheteiro, Financeiro...) e permissões globais
- **Permissao**: chave (`clientes.editar`, `vendas.cancelar`...)
- **AuditLog**: usuarioId, entidade, entidadeId, campo, valorAntes, valorDepois, data, ip

### Clientes
- **Cliente**: nome, cpf (único), rg, nascimento, email, telResidencial, celular, status (`NORMAL | BLOQUEADO | ...`), origem (`SITE | BALCAO | SAC`), senhaHash (para o site)
- **Endereco** (N por cliente): rua, numero, complemento, bairro, cidade, uf, cep, referencia, principal
- **ClienteComentario**: texto, usuarioId, data
- **ClientePreferencia**: gêneros e locais favoritos, aceite de marketing
- **CartaoFidelidade**: número, pontos/saldo, status

### Cadastros base
- **Local**: nome, endereço, cidade, capacidade, mapas
- **Produtor**: razão social, nome fantasia (sigla, ex.: DCSET), CNPJ, dados bancários para repasse
- **PontoVenda**: nome (Site, SAC Curitiba, Diskingressos Curitiba...), tipo (`ONLINE | LOJA | BILHETERIA_LOCAL`)
- **FormaPagamento**: Dinheiro, Crédito, Débito, PIX...
- **ModoEntrega**: Impresso em casa, e-ticket, retirada, entrega em domicílio
- **Genero**: Rock, Teatro, Stand-up...
- **ModalidadeModelo**: catálogo de modalidades (Inteira, Meia Estudante, Idoso, PcD, ID Jovem...)

### Evento
- **GrupoEvento**: nome (agrupa sessões, ex.: "Experiência Música e Natureza")
- **Evento**: codigo, nome, slug, localId, grupoId, status (`RASCUNHO | PARA_VENDA | ESGOTADO | ENCERRADO | CANCELADO`), formaVenda, inicioVenda, fimVenda, dataShow, aberturaCasa, maxIngressos, maxPorCpf, classificacaoEtaria, impressaoPeloSistema, layoutImpressao, descricao (rich text), obsInternas, avisoVenda, politicaEntrega, avisoBordero, promocao1, promocao2, videoUrl, acessoSomentePorLink, preVendaMascara, preVendaBanner
- **EventoImagem**: url, principal, ordem, tipo (`GALERIA | BANNER`)
- **EventoGenero** (N:N)
- **EventoModalidade**: nome, tipo, percentualMaximo, taxaPorDentro, habilitada
- **EventoPontoVenda** (N:N)
- **EventoFormaPagamento**: formaPagamentoId, dataLimite
- **EventoModoEntrega**: modoEntregaId, dataLimite
- **EventoProdutor**: produtorId, principal (bool)
- **EventoResponsavel**: usuarioId, produtorId e permissões (JSON ou tabela com as ~25 flags da tela Produtores)
- **EventoDocumento**: arquivoUrl, comentario, status
- **Despesa**: eventoId, descricao, valor, data, categoria

### Estrutura (o coração da venda)
- **Area**: eventoId, paiId (árvore), nome, descricao, cor, quantidadeInicial, quantidadeDisponivel, bloqueada, nominal, vendaRapida, ordemVendaRapida
- **Lugar** (opcional, para lugar marcado): areaId, fila, numero, status, x/y no mapa
- **AreaPreco**: areaId, modalidadeId, valor
- **AreaTaxa**: areaId, pontoVendaId, taxa (valor ou %), comissao
- **Agendamento**: eventoId, alvo (`AREA | MODALIDADE`), alvoId, acao (`BLOQUEAR | LIBERAR`), gatilho (`DATA_HORA | AREA_ZERADA`), dataHora, areaMonitoradaId, executado, executadoEm

### Vendas
- **Pedido**: codigo, clienteId, eventoId, pontoVendaId, vendedorId (usuário ou "Site"), status (`AGUARDANDO_PAGAMENTO | PAGO | CANCELADO_CLIENTE | CANCELADO_EMPRESA | ESTORNADO`), subtotal, taxas, desconto, total, modoEntregaId, enderecoEntregaId, caixaId
- **PedidoItem**: pedidoId, areaId, lugarId?, modalidadeId, valorUnitario, taxa, quantidade
- **Pagamento**: pedidoId, formaPagamentoId, valor, status, gateway, codigoTransacao, parcelas, pagoEm
- **Ingresso**: pedidoItemId, codigo (QR único e assinado), nomeTitular, cpfTitular, tipo (`VENDA | CORTESIA | PROMOTOR`), status (`VALIDO | UTILIZADO | CANCELADO`), validadoEm, validadoPor
- **Entrega**: pedidoId, status, rastreio, entregadorId
- **Reserva** (Redis + tabela): trava temporária de lugares e quantidades durante o checkout (ex.: 10 minutos)

### Caixa e financeiro
- **Caixa**: usuarioId, pontoVendaId, abertura, fechamento, valorInicial, valorFinal, status
- **MovimentoCaixa**: caixaId, tipo (`VENDA | SANGRIA | SUPRIMENTO | ESTORNO`), formaPagamento, valor
- **Bordero**: eventoId, gerado em, totais por área, modalidade, forma de pagamento e ponto de venda, taxas, despesas, valor de repasse
- **Ocorrencia**: clienteId?, pedidoId?, tipo, descricao, status, responsável
- **Mensagem**: destinatários, canal (e-mail, SMS, WhatsApp), conteúdo, status de envio

---

## 5. Regras de negócio que não podem falhar

1. **Nunca vender a mais.** Reservar quantidade e lugar dentro de uma transação (`SELECT ... FOR UPDATE` ou `UPDATE area SET disponivel = disponivel - n WHERE disponivel >= n`). A reserva expira se o pagamento não for confirmado.
2. **Limites por evento:** máximo de ingressos no total e por CPF/cartão.
3. **Meia-entrada:** respeitar o `percentualMaximo` de cada modalidade (lei da meia-entrada: 40%).
4. **Janela de venda:** respeitar o início e fim de venda do evento, a data limite de cada forma de pagamento e de cada modo de entrega, e quais pontos de venda podem vender.
5. **Preço final** = preço da área × modalidade + taxa do ponto de venda (valor ou %). A "taxa por dentro" já está inclusa no preço.
6. **Agendamentos:** job a cada minuto executa os bloqueios por data; ao zerar uma área, dispara a liberação da próxima (virada de lote).
7. **Ingresso com QR assinado** (HMAC) e validação de uso único na portaria, funcionando offline com sincronização.
8. **Cancelamento e estorno** devolvem a quantidade ao estoque da área e registram quem cancelou ("pela empresa" ou "pelo cliente").
9. **Permissão por evento:** um produtor só enxerga os eventos dele e só faz o que as flags dele permitem.
10. **Auditoria legível:** toda alteração de evento, preço ou área gera log com o campo e os valores antes e depois.
11. **LGPD:** CPF e dados pessoais com acesso restrito, consentimento de marketing e exclusão ou anonimização sob pedido.

---

## 6. Ordem de construção (roadmap)

Cada fase entrega algo utilizável. Não pule a fase 1.

| Fase | Entrega | Duração estimada (1 dev) |
|---|---|---|
| **0. Setup** | Monorepo, Docker (Postgres, Redis, MinIO), API NestJS "olá mundo", React com layout e menu, Prisma conectado, ESLint, Prettier | 2–3 dias |
| **1. Acesso** | Login, usuários, perfis, permissões, guard de rota, AuditLog automático | 1 semana |
| **2. Clientes** | Pesquisa, cadastro com abas e vários endereços, comentários, histórico de pedidos | 1 semana |
| **3. Cadastros base** | Locais, produtores, pontos de venda, formas de pagamento, modos de entrega, gêneros, modalidades | 1 semana |
| **4. Eventos** | Pesquisa, aba Cadastro, Imagens, Informações (editor rich text), Site, Classificação, Produtores e permissões, Documentação, Log | 2–3 semanas |
| **5. Estrutura** | Árvore de áreas, preços por modalidade, taxas por ponto de venda, bloqueios, venda rápida | 2 semanas |
| **6. Vendas no balcão** | Caixa (abrir e fechar), PDV com venda rápida, pedido, pagamento manual, emissão e impressão do ingresso | 2–3 semanas |
| **7. Pesquisa de vendas** | Filtros completos, detalhes do pedido, cancelamento, reimpressão em lote | 1 semana |
| **8. Site e e-commerce** | Páginas de evento, carrinho com reserva temporária, checkout, gateway (PIX e cartão), webhook de confirmação, e-mail com e-ticket | 3–4 semanas |
| **9. Ticket e validação** | Cortesias, tickets de promotor, app de validação com QR | 2 semanas |
| **10. Financeiro** | Borderô, despesas, fechamento financeiro, repasse ao produtor | 2 semanas |
| **11. Relatórios** | Vendas, diário, por forma de pagamento, por vendedor, por cliente, cortesias, cancelados, comparação entre eventos, exportação Excel e PDF | 2 semanas |
| **12. Restante** | Agendamentos, entregas, ocorrências, mensagens, cartão fidelidade, estoque, banco de imagens | 3–4 semanas |
| **13. Migração e virada** | Importar dados do Sige, rodar os dois em paralelo, treinar a equipe | 2 semanas |

---

## 7. Passo a passo para começar no VS Code

### 7.1 Instalar
- **Node.js 22 LTS**, **pnpm** (`npm i -g pnpm`), **Docker Desktop**, **Git**
- Extensões do VS Code: ESLint, Prettier, Prisma, Tailwind CSS IntelliSense, Docker, GitLens, Thunder Client (ou REST Client), Claude Code

### 7.2 Criar o projeto

```powershell
mkdir disk-novo; cd disk-novo; git init; pnpm init
```

`pnpm-workspace.yaml`:
```yaml
packages:
  - "apps/*"
  - "packages/*"
```

```powershell
pnpm dlx @nestjs/cli new apps/api --package-manager pnpm --skip-git
```

```powershell
pnpm create vite apps/admin --template react-ts
```

```powershell
cd apps/api; pnpm add @prisma/client; pnpm add -D prisma; pnpm prisma init
```

### 7.3 `docker-compose.yml`
```yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: disk
      POSTGRES_PASSWORD: disk
      POSTGRES_DB: disk
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
  redis:
    image: redis:7
    ports: ["6379:6379"]
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: disk
      MINIO_ROOT_PASSWORD: disk12345
    ports: ["9000:9000", "9001:9001"]
    volumes: [minio:/data]
volumes:
  pgdata:
  minio:
```

```powershell
docker compose up -d
```

### 7.4 `.env.example` (API)
```
DATABASE_URL=postgresql://disk:disk@localhost:5432/disk
REDIS_URL=redis://localhost:6379
JWT_SECRET=troque-isto
JWT_REFRESH_SECRET=troque-isto-tambem
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=disk
S3_ACCESS_KEY=disk
S3_SECRET_KEY=disk12345
QR_HMAC_SECRET=troque-isto
GATEWAY_API_KEY=
```

### 7.5 Primeiro trecho do `schema.prisma` (para começar na fase 1 e 2)
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Usuario {
  id         Int      @id @default(autoincrement())
  nome       String
  login      String   @unique
  email      String?  @unique
  senhaHash  String
  ativo      Boolean  @default(true)
  perfilId   Int
  perfil     Perfil   @relation(fields: [perfilId], references: [id])
  criadoEm   DateTime @default(now())
}

model Perfil {
  id         Int       @id @default(autoincrement())
  nome       String    @unique
  permissoes String[]
  usuarios   Usuario[]
}

enum StatusCliente { NORMAL BLOQUEADO INATIVO }

model Cliente {
  id             Int           @id @default(autoincrement())
  codigoLegado   Int?          @unique
  nome           String
  cpf            String?       @unique
  rg             String?
  nascimento     DateTime?
  email          String?       @unique
  telResidencial String?
  celular        String?
  status         StatusCliente @default(NORMAL)
  origem         String        @default("BALCAO")
  enderecos      Endereco[]
  comentarios    ClienteComentario[]
  criadoEm       DateTime      @default(now())
  atualizadoEm   DateTime      @updatedAt
  @@index([nome])
}

model Endereco {
  id          Int     @id @default(autoincrement())
  clienteId   Int
  cliente     Cliente @relation(fields: [clienteId], references: [id], onDelete: Cascade)
  rua         String
  numero      String?
  complemento String?
  bairro      String?
  cidade      String
  uf          String  @db.Char(2)
  cep         String?
  referencia  String?
  principal   Boolean @default(false)
}

model ClienteComentario {
  id        Int      @id @default(autoincrement())
  clienteId Int
  cliente   Cliente  @relation(fields: [clienteId], references: [id], onDelete: Cascade)
  usuarioId Int
  texto     String
  criadoEm  DateTime @default(now())
}

model AuditLog {
  id          BigInt   @id @default(autoincrement())
  usuarioId   Int?
  entidade    String
  entidadeId  String
  campo       String?
  valorAntes  String?
  valorDepois String?
  criadoEm    DateTime @default(now())
  @@index([entidade, entidadeId])
}
```

```powershell
pnpm prisma migrate dev --name inicio
```

### 7.6 Padrão de cada módulo (repita para todos)
**API**: `controller` (rotas REST) → `service` (regras) → Prisma. DTO validado com Zod ou class-validator. Toda rota com `@Permissao('clientes.editar')`.

```
GET    /clientes?cpf=&nome=&email=&telefone=&page=1   → pesquisa
GET    /clientes/:id                                  → detalhe
POST   /clientes                                      → criar
PATCH  /clientes/:id                                  → editar
DELETE /clientes/:id                                  → inativar (nunca apagar de verdade)
GET    /clientes/:id/pedidos?limit=20                 → histórico
```

**Front**: uma página de lista (filtros + `DataTable` paginada) e uma página de formulário com abas, igual ao Sige, mas sem janelas flutuantes: rotas como `/clientes`, `/clientes/123`, `/eventos/3767/estrutura`.

### 7.7 Como usar o Claude Code no VS Code
Crie um `CLAUDE.md` na raiz com o resumo deste plano (stack, pastas, convenções) e peça uma fase de cada vez, por exemplo:
> "Implemente a fase 2 (Clientes) seguindo o PLANO-NOVO-SISTEMA.md: model Prisma, módulo NestJS com CRUD e pesquisa, e páginas React de lista e cadastro com abas."

---

## 8. Migração dos dados do Sige

1. Descobrir o banco do Sige (provavelmente SQL Server, já que é .NET). Pedir acesso de leitura ou um backup.
2. Mapear tabelas antigas → novas (planilha de-para).
3. Escrever scripts de importação idempotentes (`apps/api/scripts/importar-*.ts`) na ordem: usuários → clientes e endereços → locais, produtores → eventos e estrutura → pedidos, itens e ingressos.
4. Manter os **códigos antigos** em `codigoLegado` (o cliente 1657482 e o evento 3767 continuam achados pelo mesmo número).
5. Rodar em homologação, conferir totais (quantidade de clientes, soma de vendas por evento) e só então virar.

---

## 9. Boas práticas para não repetir os problemas do Sige

- Paginação no servidor em todas as grades (o Sige trava carregando).
- Busca de cliente por CPF, nome e e-mail com índice (e `pg_trgm` para busca parcial por nome).
- Formatação e máscara de CPF, telefone, CEP (com busca automática do endereço via ViaCEP) e moeda.
- Editor rich text (Tiptap) para a descrição do evento, no lugar de HTML cru.
- Log com nomes legíveis ("Preço da modalidade Estudante: R$ 12,00 → R$ 15,00").
- Testes automatizados obrigatórios em: cálculo de preço, reserva e estoque, cancelamento, borderô.
- Backups diários do Postgres e ambientes separados (desenvolvimento, homologação, produção).

---

## 10. Pendências: telas que o vídeo não mostrou

Grave um vídeo curto ou tire prints de cada menu abaixo para completar o levantamento:

- [ ] **Caixa**: abertura, fechamento, sangria, conferência
- [ ] **Vendas**: tela de nova venda (PDV) e detalhe de um pedido
- [ ] **Ticket**: cortesias, tickets de promotor, validação
- [ ] **Ecommerce**: banners do site, destaques, cupons?
- [ ] **Estoque**: o que é controlado (ingressos físicos, papel térmico, produtos)?
- [ ] **Entregas**: fluxo de entrega e retirada
- [ ] **Cartão**: cartão fidelidade ou cartão de crédito/pré-pago?
- [ ] **Financeiro**: repasses, conciliação, contas
- [ ] **Ocorrências** e **Mensagens**
- [ ] **Relatórios**: lista completa e um exemplo de cada
- [ ] **Configuração** e **Controle de Acesso**: perfis existentes
- [ ] **Borderô**: um borderô impresso de exemplo
- [ ] Gateway de pagamento usado hoje no site (para manter ou trocar)
- [ ] Modelo da impressora térmica e layout atual do ingresso
