/**
 * Makes, measures and stores the levels of the story. See docs/story.md.
 *
 *   node tools/story.mjs make <map> [--count 6] [--seed 1] [--nr 3]   candidates for each place of a world, best first
 *   node tools/story.mjs keep <map> <nr> <seed> "<name>"             one of them becomes level <nr>
 *   node tools/story.mjs check                                        which stored levels no longer work
 *   node tools/story.mjs renew [<map>]                                new best runs for the broken ones, or for all of one world
 *
 * Look at the candidates at /tools/story.html while the dev server runs.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url), at = path => new URL(path, root);
const [what, ...rest] = process.argv.slice(2), words = [], options = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) options[rest[i].slice(2)] = Number(rest[++i]); else words.push(rest[i]);

const vite = await createServer({ root: root.pathname, configFile: false, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
const use = path => vite.ssrLoadModule(path);
const { candidate, difficultyOf, stageOf } = await use('/src/game/story/make/make.ts');
const { WORLDS, LEVELS } = await use('/src/game/story/journey.ts');
const { replay, solve } = await use('/src/generator/index.ts');
const { unpack } = await use('/src/generator/tape.ts');

const read = url => (existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null);
const drafts = map => at(`tools/candidates/${map}.json`), stored = map => at(`src/game/story/levels/${map}.json`);
const write = (url, value) => { mkdirSync(new URL('.', url), { recursive: true }); writeFileSync(url, value); };
/** One level per line, so that a changed one is one changed line. */
const store = (map, stages) => write(stored(map), `[\n${stages.map(s => JSON.stringify(s)).join(',\n')}\n]\n`);
const works = stage => stage && replay(stage.level, unpack(stage.level.proof))?.length === unpack(stage.level.proof).length + 1;

if (what === 'make') {
  const [map] = words, world = WORLDS.indexOf(map), all = (read(drafts(map)) ?? []).filter(c => !options.nr || c.nr !== options.nr || options.seed);
  if (world < 0) throw new Error(`"${map}" is not on the journey: ${WORLDS.join(', ')}`);
  for (let nr = options.nr ?? 1; nr <= (options.nr ?? LEVELS); nr++) for (let i = 0; i < (options.count ?? 6); i++) {
    const seed = (options.seed ?? 1) + i + nr * 100, begun = performance.now();
    if (all.some(c => c.nr === nr && c.seed === seed)) continue;
    const c = candidate(map, nr, seed, difficultyOf(world, WORLDS.length, nr, LEVELS)), m = c.measure;
    all.push(c);
    all.sort((a, b) => a.nr - b.nr || a.measure.boring.length - b.measure.boring.length || b.measure.score - a.measure.score);
    write(drafts(map), JSON.stringify(all));
    console.log(`${map} ${nr}, seed ${seed}: ${m.score.toFixed(1)}  ${m.seconds.toFixed(1)} s, ${m.uses.length} used, ${m.misses.length} near, ${m.teams} tricks, machine ${m.machine}  ${m.boring.join(', ')}  (${((performance.now() - begun) / 1000).toFixed(0)} s)`);
  }
} else if (what === 'keep') {
  const [map, nr, seed, name] = words, found = read(drafts(map))?.find(c => c.nr === +nr && c.seed === +seed);
  if (!found || !name) throw new Error('keep <map> <nr> <seed> "<name>": there is no such candidate, or no name');
  const stages = (read(stored(map)) ?? []).filter(s => s.id !== `${map}-${nr}`), stage = stageOf(map, +nr, name, found.level, options.tries);
  stages.push(stage);
  stages.sort((a, b) => Number(a.id.split('-').pop()) - Number(b.id.split('-').pop()));
  store(map, stages);
  console.log(`${stage.id} "${name}": best run ${(unpack(stage.level.proof).length / 60).toFixed(2)} s, the careful one took ${found.measure.seconds.toFixed(2)} s`);
} else if (what === 'check' || what === 'renew') {
  let broken = 0;
  for (const map of words.length ? words : WORLDS) {
    const stages = read(stored(map)) ?? [];
    for (const [i, s] of stages.entries()) {
      const fine = works(s);
      if (!fine) { broken++; console.log(`${s.id} "${s.name}": its best run no longer works${solve({ ...s.level, proof: undefined }).solved ? '' : ', and there is no other way'}`); }
      if (what === 'renew' && (!fine || words.length)) { const { proof, ...level } = s.level; stages[i] = stageOf(map, i + 1, s.name, fine ? s.level : level, options.tries); console.log(`${s.id}: ${unpack(proof).length} → ${unpack(stages[i].level.proof).length} ticks`); }
    }
    if (what === 'renew' && stages.length) store(map, stages);
  }
  if (what === 'check') console.log(broken ? `${broken} broken` : 'All stored levels work');
  process.exitCode = what === 'check' && broken ? 1 : 0;
} else console.log('make, keep, check or renew');
await vite.close();
