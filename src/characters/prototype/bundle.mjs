// Puts the prototype page into one self-contained HTML file: node bundle.mjs <output file>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'vite';

const here = import.meta.dirname, out = process.argv[2];
if (!out) throw new Error('usage: node bundle.mjs <output file>');
const result = await build({
  configFile: false, logLevel: 'warn', root: here,
  build: { write: false, minify: false, cssMinify: false, lib: { entry: join(here, 'page.ts'), formats: ['iife'], name: 'page' } },
});
const files = (Array.isArray(result) ? result : [result]).flatMap(r => r.output);
const js = files.find(f => f.type === 'chunk').code, css = String(files.find(f => f.fileName.endsWith('.css')).source);
const html = readFileSync(join(here, 'index.html'), 'utf8')
  .replace('<!-- styles -->', () => `<style>\n${css}</style>`)
  .replace('<!-- script -->', () => `<script>\n${js.replaceAll('</script', '<\\/script')}</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024) + ' kB');
