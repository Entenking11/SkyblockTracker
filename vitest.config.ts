import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@skyblock-tracker/shared': path.resolve(__dirname, 'shared/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['shared/src/__tests__/**/*.test.ts', 'server/src/__tests__/**/*.test.ts'],
  },
});
