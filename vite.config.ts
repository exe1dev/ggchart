import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base relativa: la stessa build gira da sito, da PWA e dentro l'app desktop
export default defineConfig({ test: { setupFiles: './test/prepara.ts' }, base: './', plugins: [react()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
