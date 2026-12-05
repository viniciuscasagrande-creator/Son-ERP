// Função da Vercel (projeto do painel): toda requisição /api/* cai aqui (vercel.json) e vai para a API
// NestJS já compilada em apps/api/dist (scripts/pos-instalacao.js com PREPARAR_API=1).
module.exports = require('../apps/api/dist/serverless.js').default;
