/** Shows the candidates of `tools/story.mjs make`, with the way the engine takes. A click plays it. Dev server only. */
import { CHARACTERS } from '../src/characters';
import { HEIGHT, WIDTH } from '../src/core/constants';
import { JOURNEY, WORLDS } from '../src/game/story/journey';
import type { Candidate } from '../src/game/story/make/make';
import { Around } from '../src/game/around';
import { drawWorld } from '../src/game/render';
import { solve, track } from '../src/generator';
import { createWorld, stepWorld } from '../src/sim/world';

const params = new URLSearchParams(location.search), map = params.get('map') ?? WORLDS[0]!, nr = Number(params.get('nr') ?? 0), most = Number(params.get('most') ?? 6);
document.querySelector('nav')!.append(...WORLDS.map(id => Object.assign(document.createElement('a'), { href: `?map=${id}`, textContent: id })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => Object.assign(document.createElement('a'), { href: `?map=${map}&nr=${n}&most=99`, textContent: `${n}` })));

function show(level: Candidate['level'], text: string): void {
  const figure = document.createElement('figure'), canvas = document.createElement('canvas'), caption = document.createElement('figcaption'), g = canvas.getContext('2d')!;
  canvas.width = WIDTH; canvas.height = HEIGHT;
  caption.innerHTML = text;
  figure.append(canvas, caption);
  document.querySelector('main')!.append(figure);
  const around = new Around(canvas);
  const { inputs } = solve(level), path = track(level, inputs), still = createWorld(level);
  const draw = (w = still, way = path.length) => {
    drawWorld(g, w, CHARACTERS[0]!, { time: w.time, calm: true }, around);
    g.fillStyle = '#fbe9d2';
    path.slice(0, way).forEach((p, i) => { if (i % 4 === 0) g.fillRect(Math.round(p.x) + 4, Math.round(p.y) + 6, 2, 2); });
  };
  draw();
  canvas.onclick = () => {
    const w = createWorld(level);
    const go = () => { if (w.tick >= inputs.length) return draw(); stepWorld(w, inputs[w.tick]!); draw(w, 0); requestAnimationFrame(go); };
    go();
  };
}

if (params.has('stored')) for (const s of JOURNEY.find(w => w.mapId === map)?.stages ?? []) show(s.level, `<b>${s.id}</b> ${s.name}`);
else {
  const all: Candidate[] = await fetch(`./candidates/${map}.json`).then(r => r.json());
  for (let n = nr || 1; n <= (nr || 8); n++) for (const { seed, level, measure: m } of all.filter(c => c.nr === n).slice(0, most)) {
    show(level, `<b>${n}, seed ${seed}</b>: ${m.score.toFixed(1)}, difficulty ${level.difficulty}, ${m.seconds.toFixed(1)} s, machine ${m.machine}, ${m.teams} tricks, ${m.wallJumps} wall jumps ${m.boring.length ? `· boring: ${m.boring.join(', ')}` : ''}<br>uses ${m.uses.join(' ')}<br>near ${m.misses.join(' ')}`);
  }
}
