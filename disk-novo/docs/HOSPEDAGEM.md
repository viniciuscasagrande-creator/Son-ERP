# Hospedagem gratuita durante a construção

Pesquisa feita em 04/12/2026 nas páginas oficiais de preços. Planos grátis mudam com frequência:
confira antes de criar as contas.

## Recomendação

| Parte | Onde | Por quê |
|---|---|---|
| Painel (React/Vite) | **Render Static Site** | Grátis, não dorme. Faz proxy de `/api/*` para a API (sem CORS) e devolve `index.html` nas rotas |
| API (NestJS) | **Render Web Service Free** (região Virginia) | 0,1 CPU e 512 MB. Deploy automático a cada push na `main`. Não pede cartão |
| Banco (PostgreSQL) | **Neon Free** (região AWS us-east-1, perto da API) | 1 GB e não expira. O Postgres grátis do Render é **apagado em 30 dias** |
| Depois: Redis | Render Key Value Free | Serve para testar filas (perde os dados ao reiniciar) |
| Depois: arquivos | **Cloudflare R2** | 10 GB grátis, sem custo de download, compatível com S3 |

Custo zero e sem cartão de crédito. O Render não tem região no Brasil, mas a latência até Virginia
(cerca de 120 a 150 ms) é aceitável para os testes da equipe.

## Armadilhas

1. **A API dorme** depois de 15 min sem uso. O primeiro acesso leva cerca de 1 min. Para os testes, dá para manter
   acordada com um "ping" a cada 10 min (as 750 h/mês cobrem só um serviço ligado o mês inteiro).
2. **Jobs a cada minuto** (virada de lote, fase 12) não rodam com a API dormindo e esgotam as horas
   grátis do Neon. Nessa fase, planejar um plano pago (Render Starter + Neon Launch, ou outra opção).
3. O plano grátis do Render **não tem disco permanente**: imagens e documentos vão para o R2, nunca para o disco.
4. O plano grátis do Render não tem "pre-deploy". O `prisma migrate deploy` roda no comando de build.
5. Neon: escrita bloqueada acima de 1 GB; o primeiro acesso depois de suspenso leva cerca de 1 s a mais.

## Alternativas

- **Fly.io (região São Paulo)**: US$ 5 de crédito por mês, máquina sempre ligada no Brasil. Exige cartão e
  cobra automaticamente acima do crédito. Uma VM pequena em SP fica perto desse limite.
- **Oracle Cloud Always Free (São Paulo)**: VM ARM gratuita e potente, mas você administra tudo,
  faltam vagas com frequência e VMs ociosas podem ser recolhidas.
- Evitar para este projeto: Vercel Hobby (proíbe uso comercial), Supabase Free (pausa após 1 semana
  sem uso), Upstash Free (poucos comandos para o BullMQ).

## Passos (Render + Neon)

1. **Neon**: criar o projeto em AWS US East e copiar a connection string direta com `?sslmode=require`.
2. **API** (Render, New > Web Service, repositório `Son-ERP`, branch `main`, Free, Virginia):
   - Root Directory: `disk-novo`
   - Build: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @disk/shared build && pnpm --filter @disk/api build && pnpm --filter @disk/api exec prisma migrate deploy`
   - Start: `node apps/api/dist/main.js`, com health check em `/api/health`
   - Variáveis: `NODE_VERSION=22`, `NODE_ENV=production`, `DATABASE_URL` (Neon), `JWT_SECRET` e
     `JWT_REFRESH_SECRET` (valores longos e aleatórios), `SEED_ADMIN_SENHA`
   - CORS: com o proxy do painel não é preciso; para outra origem use `CORS_ORIGEM` (lista separada por vírgula).
   - Antes de subir: trocar o armazenamento local de imagens e documentos (`src/armazenamento/`) por R2,
     porque o disco do plano grátis é apagado a cada deploy.
3. **Painel** (Render, New > Static Site, mesmo repositório):
   - Root Directory: `disk-novo`
   - Build: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @disk/shared build && pnpm --filter @disk/admin build`
   - Publish: `apps/admin/dist`
   - Rewrites, nesta ordem: `/api/*` → `https://<api>.onrender.com/api/*` e `/*` → `/index.html`
4. Rodar o seed uma vez da sua máquina, apontando para o Neon:
   `$env:DATABASE_URL='<neon>'; pnpm db:seed`

Fontes: render.com/docs/free, render.com/changelog (Postgres grátis expira em 30 dias), neon.com/docs/introduction/plans,
fly.io/changelog/introducing-the-free-plan, developers.cloudflare.com/r2/pricing, docs.oracle.com (Always Free).
