# Hospedagem na Vercel

O repositório já está preparado para a Vercel: arquivos `vercel.json`, função `api/index.js` e scripts em `scripts/`.
Planos e limites mudam com frequência: confira nas páginas da Vercel, do Neon e da Cloudflare antes de criar as contas.

## Como fica

| Parte | Onde | Observação |
|---|---|---|
| Painel (React) + API (NestJS) | **Vercel, projeto 1** (`disk-novo/`) | Mesmo domínio: o painel é estático e `/api/*` cai numa função Node que roda a API. Sem CORS |
| Site da loja (Next.js) | **Vercel, projeto 2** (`disk-novo/apps/site`) | Repassa `/api/*` para o domínio do projeto 1 (`API_URL`) |
| Banco (PostgreSQL) | **Neon**, pela aba Storage da Vercel | Cria `DATABASE_URL` (pooler) e `DATABASE_URL_UNPOOLED` (direta, usada nas migrations) |
| Imagens e documentos | **Cloudflare R2** (bucket privado) | O disco da Vercel não guarda arquivos. Tudo passa pela API, que confere quem pode ler |
| E-mail (ingresso em PDF) | Qualquer SMTP (Resend, Brevo, Amazon SES...) | Sem `SMTP_URL`, o e-mail não sai: fica só um aviso no log |

Regiões: `vercel.json` usa **gru1 (São Paulo)**. Crie o banco no Neon também em São Paulo (AWS sa-east-1), se a
opção aparecer. Se o banco ficar nos EUA (us-east-1), troque `"regions": ["gru1"]` por `["iad1"]` nos dois
`vercel.json`: a função precisa ficar perto do banco, porque cada tela faz várias consultas.

## Antes de começar: plano

- O plano **Hobby (grátis)** da Vercel é para uso **pessoal e não comercial**. Serve para a equipe testar durante a
  construção. Para vender ingressos de verdade, o projeto precisa do plano **Pro** (pago).
- No Hobby, o cron roda **uma vez por dia**. A expiração das reservas do site também acontece sozinha a cada
  checkout, consulta de pedido e abertura de página de evento (no máximo uma vez a cada 30 s). Para expirar
  a cada minuto mesmo sem ninguém comprando:
  - no plano Pro, troque o `schedule` do cron em `vercel.json` para `"* * * * *"`; ou
  - use um serviço de cron gratuito (por exemplo, cron-job.org) chamando
    `GET https://<painel>/api/loja/tarefas/expirar` a cada minuto, com o cabeçalho `Authorization: Bearer <CRON_SECRET>`.
- Requisições à função têm limite de **4,5 MB**. Imagens (até 5 MB) e documentos (até 20 MB) maiores que isso
  são recusados com "Arquivo grande demais". Para o painel em produção, o próximo passo é o envio direto ao R2
  (URL assinada).

## Passo a passo

### 1. Cloudflare R2 (arquivos)
1. Em R2, crie um bucket (por exemplo `disk-arquivos`). Deixe-o **privado** (sem domínio público).
2. Em "Manage R2 API Tokens", crie um token com permissão **Object Read & Write** só nesse bucket.
   Anote o Access Key ID, o Secret Access Key e o endpoint `https://<id da conta>.r2.cloudflarestorage.com`.

### 2. Projeto 1: painel + API
1. Na Vercel, clique em **Add New > Project**, importe o repositório `Son-ERP` e configure:
   - **Root Directory**: `disk-novo`
   - **Framework Preset**: Other. Instalação, build e saída já vêm do `vercel.json`: não mude.
   - Nome sugerido: `son-erp-painel`, que gera o domínio `son-erp-painel.vercel.app`.
2. Antes do primeiro deploy, abra **Storage > Create Database > Neon**, escolha a região e conecte o banco a este
   projeto. As variáveis do banco entram sozinhas.
3. Em **Settings > Environment Variables**, cadastre as variáveis abaixo. Para gerar cada segredo, rode na sua máquina:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

| Variável | Valor |
|---|---|
| `PREPARAR_API` | `1` (compila a API durante a instalação; obrigatório) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (usa a mesma versão do pnpm do projeto) |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_CLIENTE_SECRET` | segredos diferentes, longos e aleatórios |
| `QR_HMAC_SECRET` | segredo longo. **Nunca troque depois**: os QR já emitidos deixariam de valer |
| `PAGAMENTO_WEBHOOK_SEGREDO`, `CRON_SECRET` | segredos longos |
| `JWT_EXPIRA` / `JWT_REFRESH_EXPIRA` | `15m` / `7d` |
| `SITE_URL` | `https://<domínio do site>` (vai nos links dos e-mails) |
| `RESERVA_MINUTOS` | `15` |
| `ARMAZENAMENTO` | `s3` |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | os dados do R2 (passo 1) |
| `S3_REGIAO` | `auto` |
| `SMTP_URL`, `EMAIL_REMETENTE` | os dados do seu serviço de e-mail |
| `PAGAMENTO_GATEWAY` | `simulado`, até integrar o gateway real |
| `PAGAMENTO_SIMULADO_LIBERADO` | `1` **só no ambiente de testes**. Sem ela, a API se recusa a subir com o gateway simulado |
| `SEED_ADMIN_SENHA` | senha inicial do admin (usada só no passo 4) |

4. Clique em **Deploy**. A instalação compila o pacote compartilhado e a API; o build compila o painel e aplica as
   migrations no Neon pela conexão direta (`scripts/migrar.js`).

### 3. Projeto 2: site da loja
1. Crie mais um projeto a partir do mesmo repositório:
   - **Root Directory**: `disk-novo/apps/site`
   - **Framework Preset**: Next.js. O `apps/site/vercel.json` já define a instalação e o build.
2. Cadastre as variáveis `API_URL` = `https://son-erp-painel.vercel.app` (o domínio do projeto 1, sem barra no fim)
   e `ENABLE_EXPERIMENTAL_COREPACK` = `1`.
3. Faça o deploy. Depois, volte ao projeto 1, preencha `SITE_URL` com o domínio do site e faça um redeploy.
   `API_URL` vale na hora do build: se o domínio do painel mudar, faça um redeploy do site.

### 4. Primeiro acesso (uma vez só)
Na sua máquina, aponte o seed para a conexão **direta** do Neon (`DATABASE_URL_UNPOOLED`, em Settings > Environment
Variables do projeto 1) e rode:

```powershell
cd E:\Sons_ERP\disk-novo
$env:DATABASE_URL='<conexão direta do Neon>'; $env:SEED_ADMIN_SENHA='<senha inicial>'; pnpm db:seed
```

Entre no painel com `admin` e a senha inicial. O sistema pede para trocar a senha no primeiro acesso.

### 5. Conferir
- `https://<painel>/api/health` responde `{"status":"ok"}`.
- Login no painel; cadastre um evento com imagem: a imagem deve aparecer no site (ela é lida do R2).
- Faça uma compra de teste no site. Com o gateway simulado, qualquer cartão é aprovado na hora. Se `SMTP_URL`
  estiver preenchido, o e-mail com o PDF chega.
- Em **Settings > Cron Jobs**, o cron `/api/loja/tarefas/expirar` aparece. Ele só roda no deploy de produção.

## Como a função funciona

- `scripts/pos-instalacao.js` roda depois do `pnpm install`. Sempre compila `@disk/shared`; com `PREPARAR_API=1`,
  gera o Prisma Client (com o motor `rhel-openssl-3.0.x` das funções) e compila a API em `apps/api/dist`.
- `api/index.js` só carrega `apps/api/dist/serverless.js`. A API sobe uma vez por instância (`criarApp()`, a mesma
  configuração do `main.ts`) e atende as próximas requisições já pronta. A primeira, depois de um tempo parada, leva
  alguns segundos a mais.
- `vercel.json` manda `/api/*` para a função e as demais rotas para o `index.html` do painel (arquivos estáticos têm
  prioridade).
- Na Vercel (`VERCEL=1`), a API não usa relógio (`setInterval`), confia no `X-Forwarded-For` para o IP do log de
  auditoria e não grava e-mail em disco.
- Para testar a função localmente, sirva `api/index.js` num `http.createServer` com `VERCEL=1`. Foi assim que as
  suítes das fases 8 e 10 passaram antes desta entrega.

## Alternativa sem Vercel

Render (API e painel) + Neon continua possível: API com `node apps/api/dist/main.js`, painel estático com reescrita
de `/api/*` para a API, `ARMAZENAMENTO=s3` (R2) porque o disco do plano grátis é apagado a cada deploy, e
`TRUST_PROXY=1`.
