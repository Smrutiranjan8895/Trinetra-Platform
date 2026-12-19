import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'tests/**/*.test.ts',
      'shared/**/*.test.ts',
      'server/**/*.test.ts',
      'ballot-service/**/*.test.ts',
    ],
  },
});
