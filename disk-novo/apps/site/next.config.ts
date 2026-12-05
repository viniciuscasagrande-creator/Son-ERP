import type { NextConfig } from 'next';

// O site chama a API pelo próprio domínio (/api/...): sem CORS e com as imagens do evento em /api/arquivos.
const API = process.env.API_URL ?? 'http://localhost:3000';

const config: NextConfig = {
  async rewrites() {
    return [{ source: '/api/:caminho*', destination: `${API}/api/:caminho*` }];
  },
  images: { unoptimized: true },
};

export default config;
