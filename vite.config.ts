import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const hmrClientPort = process.env.VITE_HMR_CLIENT_PORT;

// 部署于 www.flydeer.com/struct-mind
export default defineConfig({
  base: '/struct-mind/',
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.VITE_PORT) || 5174,
    strictPort: true,
    ...(hmrClientPort
      ? {
          hmr: {
            host: process.env.VITE_HMR_HOST || 'localhost',
            clientPort: Number(hmrClientPort),
            protocol: process.env.VITE_HMR_PROTOCOL || 'ws',
          },
        }
      : {}),
    proxy: {
      // 不 rewrite：refresh cookie Path=/api/v1/auth 依赖路径原样透传
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
