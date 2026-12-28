import '../../../design/ui.css';
import './page.css';
import { ANIMALS as DRAWN } from '..';
import { PLAYER_H, PLAYER_W, STEP } from '../../../core/constants';
import type { Collider, InputFrame, PlayerState, View } from '../../../core/types';
import { bayer, ditherField } from '../../../design/dither';
import { COLOR } from '../../../design/palette';
import { stepPlayer } from '../../../motion/step-player';
import { TUNING } from '../../../motion/tuning';
import { createPlayer } from '../../../sim/world';
import { facingOf, frameOf, type Creature } from '../../creature';
import { blip } from '../../blip';
import { drawDeathOf, drawWinOf } from '../../effects';
import { hex } from '../../hex';
import { moss } from '../../moss';
import { GLITCH, poseOf, type Extra } from '../../pose';

/** The user's favourites first, then what is new, then the rest. */
const ORDER = ['moss', 'echo', 'clip', 'bug', 'jitter', 'buffer', 'stack', 'drift', 'spike', 'alpha', 'lint', 'heap', 'leak', 'blip', 'hex'];
const rank = (c: Creature): number => (ORDER.indexOf(c.id) + 99) % 99;
const ANIMALS = [moss, blip, hex, ...DRAWN].sort((a, b) => rank(a) - rank(b));

/** The prototype for choosing the characters. Throwaway: bundled into one file with bundle.mjs. */
const WHO: Record<string, string> = {
  fib: 'Smug fox. Its tail always arrives a bit later.',
  doze: 'Sleepy owl. Its face sometimes keeps turning.',
  lag: 'Overjoyed dog. Its back half has a slow connection.',
  jitter: 'Nervous ostrich. Hides, then checks behind it.',
  null: 'Cat. Some of it didn’t bother to load.',
  echo: 'Dramatic bat. Every entrance is repeated.',
  clip: 'Furious crab. Its claws are not always attached.',
  bug: 'Frog at peace. Its eyes have stopped talking.',
  crash: 'Stubborn goat. Never goes around anything.',
  moss: 'Mop of fur. More eyes in there than it admits.',
  blip: 'Little receiver. Very bad reception.',
  hex: 'Cut stone. Not sure about staying in one piece.',
  buffer: 'New. Snail, still loading. Its shell comes later.',
  drift: 'New. Dreamy jellyfish. Its arms arrive out of order.',
  spike: 'New. Pufferfish. Takes everything personally.',
  alpha: 'New. Chameleon, certain that nobody can see it.',
  lint: 'New. Dust bunny. Look away and there are more.',
  heap: 'New. Shy yak with more hair than fits.',
  leak: 'New. Curious fish on a trip. The water gets out.',
  stack: 'New. Three in a pile. They can’t agree on the order.',
};
const MOVES = { idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', slide: 'Wall slide', win: 'Win', die: 'Die' };
const TINTS = {
  blue: { color: COLOR.blue, shade: COLOR.blueShade },
  mint: { color: COLOR.mint, shade: COLOR.mintShade },
  violet: { color: COLOR.violet, shade: COLOR.violetShade },
};
type Tint = keyof typeof TINTS;
const TINT_NAMES: Tint[] = ['blue', 'mint', 'violet'];
const COLORS = { mixed: 'Mixed', blue: 'Blue', mint: 'Mint', violet: 'Violet' };

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let doing: keyof typeof MOVES = 'idle', tint: keyof typeof COLORS = 'mixed', glitch = GLITCH, time = 0;
const viewNow = (): View => ({ time, calm: calm.matches });

const paint = (g: CanvasRenderingContext2D, c: Creature, p: PlayerState, extra: Partial<Extra> = {}): void =>
  frameOf(c, poseOf(p, viewNow(), c.legs, c.offset, { glitch, ...extra })).paint(g, Math.round(p.x), Math.round(p.y), facingOf(p), c);

// ── Controls ──────────────────────────────────────────────────────────────

function choices<K extends string>(into: HTMLElement, options: Record<K, string>, current: K, pick: (key: K) => void): void {
  const buttons = (Object.keys(options) as K[]).map(key => {
    const b = document.createElement('button');
    b.className = 'button';
    b.textContent = options[key];
    if (key in TINTS) b.insertAdjacentHTML('afterbegin', `<span class="swatch" style="background:${TINTS[key as unknown as Tint].color}"></span>`);
    b.setAttribute('aria-pressed', String(key === current));
    b.onclick = e => {
      buttons.forEach(other => other.setAttribute('aria-pressed', String(other === b)));
      pick(key);
      giveKeysBack(e);
    };
    into.append(b);
    return b;
  });
}
choices($('moves'), MOVES, doing, key => { doing = key; cards.forEach(c => { c.since = time; }); });
choices($('colors'), COLORS, tint, key => { tint = key; });
const slider = $<HTMLInputElement>('glitch');
const readSlider = () => {
  glitch = slider.valueAsNumber / 100;
  slider.style.setProperty('--fill', `${slider.value}%`);
  $('glitch-value').textContent = `${slider.value}%`;
};
slider.oninput = readSlider;
slider.onpointerup = () => slider.blur();
readSlider();
const showCalm = () => { $('calm').hidden = !calm.matches; };
calm.onchange = showCalm;
showCalm();
/** After a mouse click the keys move the animal again, instead of pressing the button once more. */
function giveKeysBack(e: MouseEvent): void { if (e.detail) (e.currentTarget as HTMLElement).blur(); }

// ── The whole cast ──────────────────────────────────────────────────────────────

const W = 48, H = 42, FLOOR = 36, AT = 22;
function picture(w: number, h: number, floor: number, sun: [number, number, number]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  ditherField(canvas.getContext('2d')!, w, h, [COLOR.night, COLOR.plum, COLOR.crimson], (x, y) => {
    const inSun = Math.hypot(x - sun[0], y - sun[1]) < sun[2];
    return (y / floor) ** 2 * (inSun ? 1.15 : 0.45) + (inSun ? 0.35 : 0);
  });
  return canvas;
}
const sky = picture(W, H, FLOOR, [W / 2, FLOOR, 23]);

function block(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dx = 0, dy = 0): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    g.fillStyle = bayer((x + i + dx) & 7, (y + j + dy) & 7) < Math.min(0.9, (j + 2) / 24) ? COLOR.red : COLOR.orange;
    g.fillRect(x + i, y + j, 1, 1);
  }
}

const cards = ANIMALS.map((animal, i) => {
  const button = document.createElement('button');
  button.className = 'button animal';
  button.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><strong>${animal.name}</strong><small>${WHO[animal.id]}</small>`;
  button.setAttribute('aria-pressed', 'false');
  button.onclick = e => { toggle(animal.id); giveKeysBack(e); };
  $('cast').append(button);
  return { animal, button, g: button.querySelector('canvas')!.getContext('2d')!, own: TINT_NAMES[i % 3]!, since: 0, travelled: 0 };
});

function drawCard(card: (typeof cards)[number], passed: number): void {
  const { g, animal } = card, picked = trio.find(a => a.id === animal.id)?.tint;
  const c = { ...animal, ...TINTS[tint === 'mixed' ? picked ?? card.own : tint] };
  // nobody starts at exactly the same moment
  const t = time - card.since + animal.offset * 0.07, p = createPlayer({ x: 0, y: FLOOR - PLAYER_H });
  p.grounded = true;
  const speed = doing === 'walk' ? TUNING.walk : doing === 'run' ? TUNING.run : 0;
  card.travelled += speed * passed;
  const x = Math.round(card.travelled);
  g.drawImage(sky, 0, 0);
  const extra: Partial<Extra> = {};
  if (doing === 'slide') {
    const down = Math.round(t * 34);
    block(g, AT + PLAYER_W, 0, W - AT - PLAYER_W, H, 0, down);
    g.fillStyle = COLOR.crimson;
    for (let y = -(down % 16); y < H; y += 16) g.fillRect(AT + PLAYER_W, y, W, 1);
    Object.assign(p, { grounded: false, vy: 60, wall: 1, sliding: true, y: p.y - 10 });
  } else {
    g.fillStyle = COLOR.gold;
    g.fillRect(0, FLOOR, W, 2);
    block(g, 0, FLOOR + 2, W, H - FLOOR - 2, x);
  }
  if (doing === 'win') return drawWinOf(g, c, AT, p.y, t % 2.4, viewNow(), glitch);
  if (doing === 'die') {
    const at = t % 2;
    if (at > 0.6) return drawDeathOf(g, c, AT, p.y, at - 0.6, viewNow(), glitch);
  }
  if (doing === 'jump') {
    const at = (t % 1.5) / 0.8;
    if (at < 1) Object.assign(p, { grounded: false, y: p.y - Math.sin(at * Math.PI) * 11, vy: -Math.cos(at * Math.PI) * 260, vx: 40 });
    else extra.landed = (at - 1) * 0.8;
  }
  if (speed) Object.assign(p, { x, vx: speed, running: doing === 'run' });
  g.save();
  g.translate(AT - Math.round(p.x), 0);
  paint(g, c, p, extra);
  g.restore();
}

// ── The three on the ground ───────────────────────────────────────────────

interface Actor { id: string; tint: Tint; p: PlayerState; landedAt: number }
const trio: Actor[] = [];
let active = 0;
const stage = $<HTMLCanvasElement>('stage'), sg = stage.getContext('2d')!;
const SH = 90, GROUND = 78;
let sw = 0, backdrop = sky, solids: Collider[] = [];

/** The same rule as in the game: the biggest size with whole screen pixels. On narrow windows the ground gets shorter. */
function fit(): void {
  const dpr = devicePixelRatio, room = $('ground').clientWidth - 32;
  const scale = Math.max(1.5, Math.floor(Math.min(room / 512, innerHeight / 288) * dpr) / dpr);
  const w = Math.min(512, Math.floor(room / scale));
  stage.style.width = `${w * scale}px`;
  stage.style.height = `${SH * scale}px`;
  if (w === sw) return;
  sw = stage.width = w;
  stage.height = SH;
  const box = (x: number, y: number, bw: number, bh: number, kind: 'solid' | 'oneway' = 'solid'): Collider =>
    ({ x, y, w: bw, h: bh, kind, part: solids.length, vx: 0, vy: 0 });
  solids = [];
  solids.push(box(0, GROUND, w, SH - GROUND));
  solids.push(box(0, -200, 16, 200 + GROUND));
  solids.push(box(w - 16, -200, 16, 200 + GROUND));
  if (w > 260) solids.push(box(Math.round(w * 0.7), GROUND - 34, 48, 6, 'oneway'), box(Math.round(w * 0.2), GROUND - 16, 32, 16));
  const picturePlain = picture(w, SH, GROUND, [w / 2, GROUND, 82]), g = picturePlain.getContext('2d')!;
  for (const c of solids) {
    block(g, c.x, Math.max(0, c.y), c.w, Math.min(SH, c.y + c.h) - Math.max(0, c.y));
    g.fillStyle = COLOR.gold;
    if (c.y > 0) g.fillRect(c.x + (c.w === w ? 16 : 0), c.y, c.w === w ? w - 32 : c.w, 2);
  }
  backdrop = picturePlain;
  trio.forEach(place);
}
function place(a: Actor, i: number): void {
  a.p = createPlayer({ x: Math.round(sw / 2 - 5 + (i - (trio.length - 1) / 2) * Math.min(44, (sw - 60) / trio.length)), y: GROUND - PLAYER_H });
  a.p.grounded = true;
}

const say = (text: string) => { $('say').innerHTML = text; };
function toggle(id: string): void {
  const at = trio.findIndex(a => a.id === id);
  if (at >= 0) trio.splice(at, 1);
  else {
    const free = TINT_NAMES[trio.length % 3]!;
    const actor: Actor = { id, tint: free, p: createPlayer({ x: 0, y: 0 }), landedAt: -9 };
    trio.push(actor);
    fit();
    trio.forEach(place);
  }
  active = at >= 0 ? Math.min(active, Math.max(0, trio.length - 1)) : trio.length - 1;
  show();
}
function show(): void {
  try { localStorage.setItem('dither-characters', JSON.stringify(trio.map(a => [a.id, a.tint]))); } catch { /* private window */ }
  cards.forEach(c => c.button.setAttribute('aria-pressed', String(trio.some(a => a.id === c.animal.id))));
  stage.hidden = !trio.length;
  $('swap').hidden = trio.length < 2;
  $('trio').replaceChildren(...trio.map((a, i) => {
    const b = document.createElement('button');
    b.className = 'button';
    b.innerHTML = `<span class="swatch" style="background:${TINTS[a.tint].color}"></span>${i + 1} ${ANIMALS.find(c => c.id === a.id)!.name}`;
    b.setAttribute('aria-pressed', String(i === active));
    b.setAttribute('aria-label', `Move ${ANIMALS.find(c => c.id === a.id)!.name}`);
    b.onclick = e => { const byMouse = e.detail > 0; active = i; show(); if (!byMouse) ($('trio').children[i] as HTMLElement).focus(); };
    return b;
  }));
  if (trio.length) fit();
  say(trio.length
    ? '<span class="keys">A D or arrows to move, Space to jump, Shift to run. Slide down walls, jump off them.</span>'
    : 'Pick the ones you want to keep, as many as you like. They show up here at game size.');
}
$('swap').onclick = e => {
  trio.forEach(a => { a.tint = TINT_NAMES[(TINT_NAMES.indexOf(a.tint) + 1) % 3]!; });
  show();
  giveKeysBack(e);
};
stage.onpointerdown = e => {
  const r = stage.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * sw;
  const near = trio.map((a, i) => [Math.abs(a.p.x + 5 - x), i] as const).sort((a, b) => a[0] - b[0])[0];
  if (near && near[0] < 18) { active = near[1]; show(); }
};

// keys: the last direction pressed wins
const held: string[] = [];
const LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'], JUMP = ['Space', 'KeyW', 'ArrowUp'], RUN = ['ShiftLeft', 'ShiftRight'];
const GAME_KEYS = [...LEFT, ...RIGHT, ...JUMP, ...RUN];
const free = (): boolean => !document.activeElement || document.activeElement === document.body || document.activeElement === stage;
addEventListener('keydown', e => {
  if (!trio.length || !free() || e.metaKey || e.ctrlKey || e.altKey) return;
  const who = Number(e.key) - 1;
  if (trio[who]) { active = who; show(); }
  if (!GAME_KEYS.includes(e.code)) return;
  e.preventDefault();
  if (!held.includes(e.code)) held.push(e.code);
});
addEventListener('keyup', e => { const at = held.indexOf(e.code); if (at >= 0) held.splice(at, 1); });
addEventListener('blur', () => { held.length = 0; });
function input(): InputFrame {
  const last = held.filter(k => LEFT.includes(k) || RIGHT.includes(k)).at(-1);
  return {
    left: LEFT.includes(last!), right: RIGHT.includes(last!), up: false, down: false,
    jump: held.some(k => JUMP.includes(k)), run: held.some(k => RUN.includes(k)),
  };
}

const NOTHING: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** The game's first movement code plus a stand-in for walls. The real wall jump is being built elsewhere. */
function move(a: Actor, keys: InputFrame): void {
  const { p } = a, pressed = keys.jump && !p.jumpHeld, wall = p.wall;
  if (pressed && wall && !p.grounded && p.coyote <= 0) {
    p.vy = -TUNING.jump * 0.92; p.vx = -wall * TUNING.run; p.facing = -wall as 1 | -1;
    p.jumping = true; p.jumpHeld = true; p.sliding = false; p.wall = 0;
    away = 0.16;
  }
  away = Math.max(0, away - STEP);
  const steer = away > 0 && a === trio[active] ? { ...keys, left: p.vx < 0, right: p.vx > 0, run: true } : keys;
  const { events } = stepPlayer(p, steer, solids, solids.map(() => 0), { x: 0, y: 0 }, STEP);
  if (events.some(e => e.type === 'land')) a.landedAt = time;
  const beside = (x: number): boolean => solids.some(c => c.kind === 'solid' && x < c.x + c.w && x + PLAYER_W > c.x && p.y < c.y + c.h && p.y + PLAYER_H > c.y + 4);
  p.wall = p.grounded ? 0 : beside(p.x + 1) ? 1 : beside(p.x - 1) ? -1 : 0;
  p.sliding = p.wall !== 0 && p.vy > 0 && (p.wall > 0 ? keys.right : keys.left);
  if (p.sliding) p.vy = Math.min(p.vy, 56);
}
let away = 0;

function drawStage(): void {
  sg.drawImage(backdrop, 0, 0);
  trio.forEach((a, i) => {
    const c = { ...ANIMALS.find(x => x.id === a.id)!, ...TINTS[a.tint] };
    paint(sg, c, a.p, { landed: time - a.landedAt });
    if (i !== active || trio.length < 2) return;
    const x = Math.round(a.p.x) + 5, y = Math.round(a.p.y) - 17;
    sg.fillStyle = COLOR.gold;
    for (let k = 0; k < 3; k++) sg.fillRect(x - 2 + k, y + k, 5 - k * 2, 1);
  });
}

// ── Go ────────────────────────────────────────────────────────────────────

try {
  for (const [id, was] of JSON.parse(localStorage.getItem('dither-characters') ?? '[]') as [string, Tint][]) {
    if (ANIMALS.some(a => a.id === id) && was in TINTS) trio.push({ id, tint: was, p: createPlayer({ x: 0, y: 0 }), landedAt: -9 });
  }
} catch { /* start empty */ }
show();
addEventListener('resize', () => { if (trio.length) fit(); });

let last = performance.now(), owed = 0;
(function frame(now: number) {
  requestAnimationFrame(frame);
  const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  time += passed;
  for (const card of cards) drawCard(card, passed);
  if (!trio.length) return;
  owed += passed;
  while (owed >= STEP) { owed -= STEP; trio.forEach((a, i) => move(a, i === active ? input() : NOTHING)); }
  drawStage();
})(last);
