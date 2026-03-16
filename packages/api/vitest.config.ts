import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/__tests__/**/*.test.ts', 'src/tests/**/*.test.ts'],
    environment: 'node',
    globals: true,
  },
  resolve: {
    alias: {
      '@synthetica/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
      '@synthetica/shared/': fileURLToPath(new URL('../shared/src/', import.meta.url)),
    },
  },
});
