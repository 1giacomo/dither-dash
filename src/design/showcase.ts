import './ui.css';
import './showcase.css';
import { CHARACTERS } from '../characters';
import { HEIGHT, STEP, TILE, WIDTH } from '../core/constants';
import type { World } from '../core/types';
import { MAPS, drawBase } from '../maps';
import { drawPiece, makePiece, PIECES } from '../pieces';
import { give } from '../pieces/powers/act';
import { drawPowerBehind, drawPowerFront } from '../pieces/powers/aura';
import { DASH, POWERS, STAR } from '../pieces/powers/kinds';
import { createPlayer } from '../sim/world';
import { capElement, capWord, drawCapText, PAD_PARTS, PADS } from './caps';
import { drawGamepad, PAD_SIZE } from './gamepad';
import { ditherRamp, ditherRect } from './dither';
import { glitch } from './glitch';
import { COLOR } from './palette';
import { drawText } from './text';
import { setTheme, SUNSET, withTheme } from './theme';
import { THEMES } from '../maps/themes';

/** A live page with everything the game is drawn with. New pieces, maps and characters show up by themselves. */
const page = document.querySelector('#page')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const loops: ((time: number) => void)[] = [];
/** The world that characters and components are shown in. /design.html?theme=forest opens with another one. */
let world = THEMES.find(t => t.id === new URLSearchParams(location.search).get('theme')) ?? SUNSET;
const sky = (g: CanvasRenderingContext2D) => { g.fillStyle = world.sky[0]; g.fillRect(0, 0, g.canvas.width, g.canvas.height); };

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

page.append(el('<header><h1>Dither Dash design system</h1><p class="hint">Every world has its own colors. Danger, the goal and you look the same in all of them.</p></header>'));

// Colours
const colors = section('Colors', 'The sunset, and what looks the same in every world. The colors of the characters appear nowhere else.');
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

// Keys and buttons
const caps = section('Keys and buttons', 'capElement(name) on the page, drawCap(g, name, x, y, pressed) in the level. Pressed ones sink in and turn gold. In a sentence: capSentence and drawCapText, with the name in square brackets.');
const KEYS = ['WASD', 'Arrows', 'Space', 'Shift', 'Tab', 'Esc', 'Q', 'E', 'R', 'N', 'F', '1', '2', '3', '←', '→', '↑', '↓'];
const PAD_NAMES = { xbox: 'Xbox and others', dualsense: 'DualSense', dualshock: 'DualShock', nintendo: 'Nintendo' };
for (const [title, names] of [['Keyboard', KEYS], ...PADS.map(kind => [PAD_NAMES[kind], PAD_PARTS.map(part => `${kind} ${part}`)] as const)] as const) {
  const row = el(`<div class="caps"><strong>${title}</strong></div>`);
  for (const name of names) {
    const both = el(`<span class="pair"><span>${capWord(name)}</span></span>`);
    both.prepend(capElement(name), capElement(name, true));
    row.append(both);
  }
  caps.append(row);
}
const wholes = PADS.map(kind => { const g = canvas(PAD_SIZE.w + 8, PAD_SIZE.h + 8); drawGamepad(g, kind, ['stick', 'dpad', 'bottom', 'r2'], 4, 4); return g.canvas; });
const whole = el('<div class="grid"></div>');
whole.append(...wholes);
caps.append(whole);
const spoken = canvas(320, 40), spokenBox = el('<div class="wide"></div>');
ditherRamp(spoken, { x: 0, y: 0, w: 320, h: 40 }, [COLOR.night, COLOR.plum, COLOR.crimson]);
drawCapText(spoken, 'Hold [Space] in the air', 80, 13, (text, x, y) => drawText(spoken, text, x, y, COLOR.ink), 'center');
drawCapText(spoken, '[xbox l2] [xbox r2] choose', 240, 12, (text, x, y) => drawText(spoken, text, x, y, COLOR.ink), 'center');
spokenBox.append(spoken.canvas);
caps.append(spokenBox);

// Themes
const looks = section('Themes', 'Every map has its own colors and material. Red hazards, the golden goal and the dark rim around the player stay the same everywhere. Pick one to see characters and components in it.');
const picker = el('<div class="grid"></div>');
for (const theme of THEMES) {
  const colors = [...theme.sky, theme.edge, theme.light, theme.mid, theme.dark, theme.deep, theme.line, theme.outline];
  const card = el(`<button class="card theme" aria-pressed="${theme === world}"><div class="bars">${colors.map(c => `<i style="background:${c}"></i>`).join('')}</div><strong>${theme.id}</strong><span>${theme.material}</span></button>`);
  card.onclick = () => { world = theme; picker.querySelectorAll('.card').forEach(c => c.setAttribute('aria-pressed', String(c === card))); };
  picker.append(card);
}
looks.append(picker);

// Characters
const people = section('Characters', 'Standing and running.');
const cast = el('<div class="grid"></div>');
for (const c of CHARACTERS) {
  const g = canvas(64, 32), card = el(`<div class="card"><strong>${c.name}</strong><span>${c.color}</span></div>`);
  card.prepend(g.canvas);
  cast.append(card);
  loops.push(time => {
    // there are many of them: only those one can see
    const { top, bottom } = g.canvas.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) return;
    sky(g);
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
  const sim = { time: 0, tick: 0, pieces: [rt], base: [], god: false, player: createPlayer({ x: -999, y: -999 }) } as unknown as World;
  loops.push(time => {
    while (sim.time < time) { sim.time += STEP; sim.tick++; def.step?.(rt, STEP, sim); }
    sky(g);
    g.save();
    g.translate(Math.round((w - reach.w) / 2 - reach.x), Math.round((h - reach.h) / 2 - reach.y));
    drawPiece(g, rt, { time, calm: calm.matches });
    g.restore();
  });
}
parts.append(shelf);

// Power-ups
const boosts = section('Power-ups', 'Carried, in use, and about to run out. They are drawn around the character, so they fit every one of them.');
const boosters = el('<div class="grid"></div>');
POWERS.forEach((kind, n) => {
  const g = canvas(176, 72), card = el(`<div class="card"><strong>${kind.name}</strong><span>${kind.how}</span></div>`);
  card.prepend(g.canvas);
  boosters.append(card);
  loops.push(time => {
    sky(g);
    const c = CHARACTERS[(n + Math.floor(time / 3)) % CHARACTERS.length]!, view = { time, calm: calm.matches };
    const full = kind.amount?.default ?? 1, last = kind.lasts === 'uses' || kind.lasts === 'once' ? 1 : full * 0.15;
    for (const [x, left, busy] of [[24, full, false], [82, full * 0.7, true], [140, last, false]] as const) {
      const p = createPlayer({ x, y: 34 });
      give(p, kind.id, full);
      p.powerLeft = kind.lasts === 'uses' ? Math.ceil(left) : left;
      p.powerOn = busy;
      p.grounded = !busy;
      p.running = true;
      if (busy) { p.vx = 150; p.vy = 40; if (kind.id === DASH) p.dash = 0.1; }
      if (kind.id === STAR) p.safe = left;
      const w = { player: p, pieces: [] } as unknown as World;
      g.save();
      drawPowerBehind(g, c, w, view);
      c.draw(g, p, view);
      drawPowerFront(g, c, w, [], view);
      g.restore();
    }
  });
});
boosts.append(boosters);

// Maps
const atlas = section('Maps', 'The fixed part of every level.');
const places = el('<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))"></div>');
for (const map of MAPS) {
  const g = canvas(WIDTH, HEIGHT), card = el(`<div class="card"><strong>${map.name}</strong><span>${map.starts.length} starts · ${map.goals.length} goals</span></div>`);
  const still = canvas(WIDTH, HEIGHT);
  loops.push(time => withTheme(map.theme, () => {
    g.drawImage(still.canvas, 0, 0);
    g.save(); map.scene?.(g, { time, calm: calm.matches }); g.restore();
    g.drawImage(ground.canvas, 0, 0);
  }));
  const ground = canvas(WIDTH, HEIGHT);
  withTheme(map.theme, () => { map.backdrop(still); drawBase(ground, map); });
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
  setTheme(world);
  for (const loop of loops) loop(time);
})();
