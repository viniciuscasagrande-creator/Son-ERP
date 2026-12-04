# CLAUDE.md

Novo sistema de bilheteria que substitui o Disk Sige (desktop .NET). O plano completo, com
telas levantadas do sistema antigo, modelo de dados e roadmap, está em `docs/PLANO-NOVO-SISTEMA.md`.
Leia-o antes de implementar uma fase nova.

## Stack
- Monorepo pnpm: `apps/api` (NestJS 11 + Prisma 6 + PostgreSQL), `apps/admin` (React 19 + Vite + Tailwind 4 + TanStack Query + React Router 7), `packages/shared` (TypeScript compilado para CommonJS).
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
- `pnpm dev`, `pnpm build`, `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:studio`

## Estado atual
- Fase 0: esqueleto. Fase 1: login JWT com refresh, troca obrigatória de senha provisória,
  bloqueio após 5 erros, usuários, perfis, permissões por rota e menu, log de alterações.
- Fase 2: Clientes completo. API com pesquisa (inclui status), criar, `PATCH` parcial com
  sincronização da lista de endereços, comentários; painel com pesquisa paginada e cadastro com abas
  (`features/clientes/ClienteFormPage.tsx`). Endereços entram no log achatados como `endereco#<id>.<campo>`.
- Histórico de pedidos e cartão fidelidade são abas reservadas (fases 6 e 12).
- Próximo: fase 3 (cadastros base: locais, produtores, pontos de venda, formas de pagamento,
  modos de entrega, gêneros, modalidades).
