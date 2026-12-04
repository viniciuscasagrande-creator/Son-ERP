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
- `pnpm dev`, `pnpm build`, `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:studio`

## Estado atual
- Fase 0: esqueleto. Fase 1: login JWT com refresh, troca obrigatória de senha provisória,
  bloqueio após 5 erros, usuários, perfis, permissões por rota e menu, log de alterações.
- Fase 2: Clientes completo. API com pesquisa (inclui status), criar, `PATCH` parcial com
  sincronização da lista de endereços, comentários; painel com pesquisa paginada e cadastro com abas
  (`features/clientes/ClienteFormPage.tsx`). Endereços entram no log achatados como `endereco#<id>.<campo>`.
- Histórico de pedidos e cartão fidelidade são abas reservadas (fases 6 e 12).
- Fase 3: cadastros base no menu **Configuração** (abas Locais, Produtores, Pontos de venda,
  Formas de pagamento, Modos de entrega, Gêneros, Modalidades). API genérica em `src/cadastros/`:
  um `CadastroService` + controller gerado por `criarCadastroController` para cada cadastro; regras
  próprias ficam em `normalizar` no `cadastros.module.ts`. No painel, `features/configuracao/CadastroAba.tsx`
  é genérico e cada cadastro é só configuração em `cadastros.tsx`. Leitura liberada a qualquer logado
  (alimenta listas de seleção); criar/salvar exige `cadastros.editar`. Salvar é `PUT` com o registro inteiro.
- Tema claro/escuro por usuário (ver "Visual").
- Próximo: fase 4 (Eventos: pesquisa, cadastro, imagens, informações, site, classificação,
  produtores e permissões por evento, documentação, log).
