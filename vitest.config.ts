import { defineConfig } from 'vitest/config';

// Las pruebas son solo de lógica (sin navegador).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
