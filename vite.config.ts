import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths: the same build works at / and under a project page's /<repository>/.
  base: './',
  // 127.0.0.1 keeps the dev server off the network.
  // Other sessions work in .claude/worktrees: their edits must not reload this page.
  server: { host: '127.0.0.1', port: 5180, watch: { ignored: [`${new URL('.claude/worktrees', import.meta.url).pathname}/**`] } },
  build: { rollupOptions: { input: ['index.html', 'design.html'] } },
  // Only there to end a test that hangs. Building levels takes minutes on GitHub or a busy computer, so tests set no limits of their own.
  test: { testTimeout: 600_000, include: ['tests/**/*.test.ts', 'src/**/*.test.ts'] },
});
