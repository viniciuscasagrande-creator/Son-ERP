// Roda depois do `pnpm install` (inclusive na Vercel, antes de qualquer build):
// - sempre compila @disk/shared (a API e o site usam o dist em CommonJS);
// - com PREPARAR_API=1 (projeto do painel na Vercel), gera o Prisma Client e compila a API, para a função
//   api/index.js só carregar apps/api/dist, sem depender da ordem de build da Vercel.
const { execSync } = require('node:child_process');
const rodar = (cmd) => execSync(cmd, { stdio: 'inherit' });

rodar('pnpm --filter @disk/shared build');
if (process.env.PREPARAR_API === '1') {
  rodar('pnpm --filter @disk/api exec prisma generate');
  rodar('pnpm --filter @disk/api build');
}
