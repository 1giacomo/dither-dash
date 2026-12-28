import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 127.0.0.1 keeps the dev server off the network.
  // Other sessions work in .claude/worktrees: their edits must not reload this page.
  server: { host: '127.0.0.1', port: 5180, watch: { ignored: [`${new URL('.claude/worktrees', import.meta.url).pathname}/**`] } },
  build: { rollupOptions: { input: ['index.html', 'design.html'] } },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts'] },
});
