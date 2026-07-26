import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 部署于 www.flydeer.com/struct-mind
export default defineConfig({
  base: '/struct-mind/',
  plugins: [react(), tailwindcss()],
});
