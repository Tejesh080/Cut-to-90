import { defineConfig } from 'vitest/config';

// The AI test set calls the real AI, so it runs on its own (`npm run eval`), never with `npm test`.
export default defineConfig({
  test: { environment: 'node', include: ['evals/**/*.eval.ts'], testTimeout: 15 * 60 * 1000 },
});
