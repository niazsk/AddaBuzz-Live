import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// Temporary visual-preview harness for the invite landing page.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'invite-out',
    emptyOutDir: true,
    rollupOptions: { input: path.resolve('invite-preview/index.html') },
  },
});
