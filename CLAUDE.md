# E:\Sons_ERP

**Este é o caminho real e único do projeto.** O código fica em `disk-novo/`, e o `CLAUDE.md` dele vale para o código.

- As fases 0 e 1 nasceram numa pasta temporária do Claude Desktop (`AppData\Local\Claude-Data\...`). Essa pasta está **obsoleta**: nunca copie nem sincronize nada dela para cá. Todas as fases, a partir da 2, são feitas direto em `E:\Sons_ERP\disk-novo`.
- Banco de desenvolvimento: um Postgres próprio na porta **5433** (dados em `pgdata/`, usuário e senha `disk`), separado do PostgreSQL 18 da máquina (5432, que não é nosso). Use `banco.ps1 ligar|desligar|status`. O `disk-novo/apps/api/.env` aponta para ele.
- Se a porta 3000, a 5173 ou a 5433 estiver ocupada, provavelmente é este próprio projeto rodando (API, painel e banco).
- O Docker Desktop está instalado, mas só funciona depois que a virtualização (SVM) for ligada na BIOS.
- Plano completo: `PLANO-NOVO-SISTEMA.md`, que também está em `disk-novo/docs/`.
