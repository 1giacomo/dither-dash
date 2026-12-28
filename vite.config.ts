import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 127.0.0.1 keeps the dev server off the network.
  server: { host: '127.0.0.1', port: 5180 },
  build: { rollupOptions: { input: ['index.html', 'design.html'] } },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts'] },
});
