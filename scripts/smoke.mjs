// Checks a build that is being served: node scripts/smoke.mjs <address> [sha256 of index.html + design.html]
// Loads both pages and every file they name, found the way a browser finds them. With the checksum, it also
// waits until the pages are the new ones and not what a cache still holds.
import { createHash } from 'node:crypto';

const [address, wanted] = process.argv.slice(2);
if (!address) throw new Error('Usage: node scripts/smoke.mjs <address> [sha256]');
const root = new URL(address.endsWith('/') ? address : `${address}/`);
// GitHub's caches may hold a page for 10 minutes.
const patience = ['127.0.0.1', 'localhost'].includes(root.hostname) ? 30_000 : 12 * 60_000;

const TYPES = { js: /javascript/, css: /^text\/css/, html: /^text\/html/ };

async function load(url) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!answer.ok) throw new Error(`${url} answers ${answer.status}`);
  const type = answer.headers.get('content-type') ?? '';
  // Some servers send a page instead of "not found".
  if (!TYPES[/\.(js|css)$/.exec(url.pathname)?.[1] ?? 'html'].test(type)) throw new Error(`${url} is served as "${type}"`);
  return answer.text();
}

async function check() {
  const pages = [root, new URL('design.html', root)];
  const texts = await Promise.all(pages.map(load));
  if (wanted && createHash('sha256').update(texts.join('')).digest('hex') !== wanted) throw new Error('The pages are not the new ones yet');

  const seen = new Set();
  const follow = async (text, from, pattern) => {
    for (const [, path] of text.matchAll(pattern)) {
      const url = new URL(path, from);
      if (seen.has(url.href)) continue;
      seen.add(url.href);
      const found = await load(url);
      // A script names the scripts it imports and the worker it starts.
      if (url.pathname.endsWith('.js')) await follow(found, url, /["'`]([\w./-]+\.(?:js|css))["'`]/g);
    }
  };
  for (const [i, page] of pages.entries()) {
    const before = seen.size;
    await follow(texts[i], page, /(?:src|href)="([^"]+\.(?:js|css))"/g);
    if (seen.size === before) throw new Error(`${page} names no files of its own`);
  }
  if (![...seen].some(url => /\/worker-[^/]*\.js$/.test(url))) throw new Error('No script names the worker that builds the levels');
  return [...pages.map(String), ...seen];
}

for (const end = Date.now() + patience; ;) {
  try {
    console.log(`All there:\n${(await check()).join('\n')}`);
    break;
  } catch (error) {
    const why = error.cause?.code ?? error.message;
    if (Date.now() > end) {
      console.error(`Smoke check failed: ${why}`);
      process.exit(1);
    }
    console.log(`Not yet: ${why}`);
    await new Promise(done => setTimeout(done, patience / 40));
  }
}
