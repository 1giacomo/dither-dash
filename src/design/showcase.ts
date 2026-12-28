import './ui.css';
import './showcase.css';
import { CHARACTERS } from '../characters';
import { STEP, TILE } from '../core/constants';
import type { World } from '../core/types';
import { MAPS, drawBase } from '../maps';
import { PIECES, makePiece } from '../pieces';
import { createPlayer } from '../sim/world';
import { ditherRamp, ditherRect } from './dither';
import { glitch } from './glitch';
import { COLOR } from './palette';
import { drawText } from './text';

/** A live page with everything the game is drawn with. New pieces, maps and characters show up by themselves. */
const page = document.querySelector('#page')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const loops: ((time: number) => void)[] = [];

const el = (html: string): HTMLElement => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};
function section(title: string, text: string): HTMLElement {
  const s = el(`<section><h2>${title}</h2><p>${text}</p></section>`);
  page.append(s);
  return s;
}
function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

page.append(el('<header><h1>Dither Dash design system</h1><p class="hint">The world is warm, danger is red and flickers, and only you are cool.</p></header>'));

// Colours
const colors = section('Colors', 'Sunset colors for the world. Blue, mint and violet belong to the characters and appear nowhere else.');
const swatches = el('<div class="grid"></div>');
for (const [name, value] of Object.entries(COLOR)) swatches.append(el(`<div class="card"><div class="swatch" style="background:${value}"></div><strong>${name}</strong><span>${value}</span></div>`));
colors.append(swatches);

// Dither
const dither = section('Dither', 'Never blend or fade. Mix two colors with the 8×8 pattern instead: ditherRect for a flat amount, ditherRamp for a gradient.');
const ramps = canvas(320, 64);
ditherRamp(ramps, { x: 0, y: 0, w: 156, h: 64 }, [COLOR.night, COLOR.plum, COLOR.gold, COLOR.orange, COLOR.red, COLOR.crimson, COLOR.night]);
for (let i = 0; i < 10; i++) ditherRect(ramps, { x: 164 + i * 16, y: 0, w: 14, h: 64 }, COLOR.orange, (i + 1) / 10);
const wide = el('<div class="wide"></div>');
wide.append(ramps.canvas);
dither.append(wide);

// Text
const type = section('Text', 'In the game: a 3×5 pixel font with drawText. In panels: the system monospace font, sentence case.');
const words = canvas(320, 40);
drawText(words, 'Dither Dash', 4, 4, COLOR.ink, 3);
drawText(words, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 .,!?:-+/%()', 4, 28, COLOR.dim);
const sample = el('<div class="wide"></div>');
sample.append(words.canvas);
type.append(sample);

// Controls
section('Controls', 'Square corners, one gold primary action per panel. Classes: button, field, slider, input, select, panel.').append(el(`
  <div class="panel" style="max-width:360px">
    <h2>Panel</h2>
    <label class="field"><span>Speed</span><input class="slider" type="range" value="40" style="--fill:40%"><output>40</output></label>
    <div class="row"><button class="button primary">Shuffle</button><button class="button" aria-pressed="true">Selected</button><button class="button">Restart</button></div>
  </div>`));

// Characters
const people = section('Characters', 'Standing and running.');
const cast = el('<div class="grid"></div>');
for (const c of CHARACTERS) {
  const g = canvas(64, 32), card = el(`<div class="card"><strong>${c.name}</strong><span>${c.color}</span></div>`);
  card.prepend(g.canvas);
  cast.append(card);
  loops.push(time => {
    g.clearRect(0, 0, 64, 32);
    const p = createPlayer({ x: 10, y: 14 });
    p.grounded = true;
    for (const [x, vx] of [[10, 0], [42, 150]] as const) {
      g.save();
      c.draw(g, { ...p, x, vx, running: vx > 0 }, { time, calm: calm.matches });
      g.restore();
    }
  });
}
people.append(cast);

// Pieces
const parts = section('Components', 'Every piece the level generator can place, running with its default settings.');
const shelf = el('<div class="grid"></div>');
for (const def of PIECES) {
  const piece = makePiece(def.type, 1, 0, 0), reach = def.reach(piece), pad = TILE / 2;
  const w = Math.max(80, reach.w + pad * 2), h = Math.max(48, reach.h + pad * 2);
  const g = canvas(w, h), card = el(`<div class="card"><strong>${def.name}</strong><span>${def.type} · ${def.role} · danger ${def.danger}</span></div>`);
  card.prepend(g.canvas);
  shelf.append(card);
  const rt = { piece, def, state: def.create(piece) };
  const world = { time: 0, tick: 0, pieces: [rt], base: [], god: false, player: createPlayer({ x: -999, y: -999 }) } as unknown as World;
  loops.push(time => {
    while (world.time < time) { world.time += STEP; world.tick++; def.step?.(rt, STEP, world); }
    g.clearRect(0, 0, w, h);
    g.save();
    g.translate(Math.round((w - reach.w) / 2 - reach.x), Math.round((h - reach.h) / 2 - reach.y));
    def.draw(g, rt, { time, calm: calm.matches });
    g.restore();
  });
}
parts.append(shelf);

// Maps
const atlas = section('Maps', 'The fixed part of every level..');
const places = el('<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))"></div>');
for (const map of MAPS) {
  const g = canvas(512, 288), card = el(`<div class="card"><strong>${map.name}</strong><span>${map.starts.length} starts · ${map.goals.length} goals</span></div>`);
  map.backdrop(g);
  drawBase(g, map);
  card.prepend(g.canvas);
  places.append(card);
}
atlas.append(places);

// Glitch
const broken = section('Glitch', 'The picture tears when you die. Skipped for people who ask for less motion.');
const torn = canvas(320, 60), tornBox = el('<div class="wide"></div>');
tornBox.append(torn.canvas);
broken.append(tornBox);
loops.push(time => {
  ditherRamp(torn, { x: 0, y: 0, w: 320, h: 60 }, [COLOR.night, COLOR.plum, COLOR.crimson]);
  drawText(torn, 'Signal lost', 160, 22, COLOR.ink, 3, 'center');
  if (!calm.matches) glitch(torn, 0.5 + 0.5 * Math.sin(time * 1.5), time);
});

const started = performance.now();
(function frame() {
  requestAnimationFrame(frame);
  // never more than a second at once, so a tab left in the background catches up gently
  const time = (performance.now() - started) / 1000;
  for (const loop of loops) loop(time);
})();
