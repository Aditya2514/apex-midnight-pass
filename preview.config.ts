import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// Standalone, single-file playable preview (not part of the Devvit build).
export default defineConfig({
  root: fileURLToPath(new URL('./src/preview', import.meta.url)),
  plugins: [react(), tailwind(), viteSingleFile()],
  resolve: {
    alias: {
      '@devvit/web/client': fileURLToPath(new URL('./src/preview/devvit-stub.ts', import.meta.url)),
    },
  },
  build: { outDir: fileURLToPath(new URL('./dist-preview', import.meta.url)), emptyOutDir: true },
});
