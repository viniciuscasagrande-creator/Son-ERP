import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Usa o código-fonte do pacote shared (o dist em CommonJS é para a API).
    alias: {
      '@disk/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Repassa /api para a API NestJS, sem problema de CORS no desenvolvimento.
    // API_URL permite apontar para outra porta sem mudar este arquivo.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
  },
});
