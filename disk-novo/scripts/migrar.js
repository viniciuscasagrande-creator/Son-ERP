// Build da Vercel (projeto do painel): aplica as migrations no banco.
// Usa a conexão direta (DIRECT_URL, ou DATABASE_URL_UNPOOLED da integração Neon da Vercel): migration não roda pelo pooler.
const { execSync } = require('node:child_process');
const url = process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('Sem DATABASE_URL: migrations não aplicadas');
  process.exit(0);
}
execSync('pnpm --filter @disk/api exec prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
