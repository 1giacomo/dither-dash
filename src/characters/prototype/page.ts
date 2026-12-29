import '../../design/ui.css';
import './page.css';
import * as cast from '../cast';
import { PLAYER_H, PLAYER_W, STEP } from '../../core/constants';
import type { Collider, InputFrame, PlayerState, View } from '../../core/types';
import { bayer, ditherField } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { stepPlayer } from '../../motion/step-player';
import { TUNING } from '../../motion/tuning';
import { createPlayer } from '../../sim/world';
import { CREATURES } from '..';
import { drawDanceOf } from '../dance';
import { DANCE_KEY } from '../idle';
import { facingOf, frameOf, type Creature } from '../creature';
import { drawDeathOf, drawWinOf } from '../effects';
import { GLITCH, moveOf, poseOf } from '../pose';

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
  buffer: 'Snail, still loading. Its shell comes later.',
  drift: 'Dreamy jellyfish. Its arms arrive out of order.',
  spike: 'Pufferfish. Offended, even when nothing happened.',
  raw: 'Tiny tiger. Its own roar scares the stripes off it.',
  alpha: 'Chameleon, certain that nobody can see it.',
  lint: 'Dust bunny. Look away and there are more.',
  heap: 'Shy yak with more hair than fits.',
  leak: 'Curious fish on a trip. The water gets out.',
  stack: 'Three in a pile. They can’t agree on the order.',
  tilt: 'Flamingo. Perfect posture, until it tips over.',
  byte: 'Snake in blocks. Only turns at right angles.',
  beta: 'Egg. Not finished, but went out anyway.',
  mono: 'Panda. Black and white, but not always the same way.',
  root: 'Mole. Certain of everything, sees none of it.',
  fork: 'Solemn moose. Its antlers never stop branching.',
  skew: 'Giraffe. Its head is somewhere else. Literally.',
  paste: 'Mother duck. Not every copy went well.',
  undo: 'Axolotl. Loses parts, puts them back, keeps smiling.',
  zip: 'Hamster. It all fits if you press hard enough.',
  rex: 'Dinosaur from a very old version. Half the pixels.',
  debug: 'Anteater. Finds every bug, except those on its back.',
  crawl: 'Spider that wants a hug. The leg count is a guess.',
  cloud: 'Grumpy thundercloud. Can’t keep anything to itself.',
  boot: 'Dignified penguin. Restarts without warning.',
  hang: 'Sloth. Four pictures a second is plenty.',
  meg: 'Elephant. Its trunk leaves in front and returns behind.',
  ping: 'Kangaroo. The little one reacts a second later.',
  sync: 'Seal with a ball. The two are never quite together.',
  swipe: 'Raccoon. Steals out of habit, now from itself.',
  java: 'Mug of coffee. Drank itself and can’t stop shaking.',
  cookie: 'Cookie. Asks if you accept. Asks again tomorrow.',
  kernel: 'Grain of corn under pressure. Pops in every jump.',
  caps: 'Mushroom. SPEAKS LIKE THIS. The key is stuck.',
  socket: 'Left sock. Still looking for a connection.',
  toast: 'Toaster. Pops up when nobody asked.',
  floppy: 'Disk. Everybody knows its face from the save button.',
  volt: 'Light bulb full of ideas. Loose contact.',
  burn: 'Campfire. Calls itself a firewall, fears drizzle.',
  cursor: 'Pointer. Points at everything, clicks on nothing.',
  tick: 'Alarm clock. Always exact, just not about now.',
  float: 'Balloon. Knows where it is, give or take a rounding error.',
  pin: 'Cactus. Please don’t enter it anywhere.',
  cache: 'Chest. Remembers everything, hands you something else.',
  brick: 'Brick. Not responding since the last update.',
  draft: 'Sheet of paper, version 47. Flies when it jumps.',
  bare: 'Skeleton rabbit. Its ears hop a moment later.',
  trace: 'Skeleton giraffe. One bone in its neck is missing.',
  retry: 'Skeleton cat. Falls apart, then tries again.',
  fetch: 'Skeleton dog. Brings back a bone. Whose?',
  tar: 'Dinosaur skeleton. Sometimes put together wrong.',
  phish: 'Fish bones. Looks trustworthy. Has an offer.',
  daemon: 'Ghost fox. Runs in the background.',
  bit: 'Snake from an old phone. Grows until it bites itself.',
  sprite: 'Arcade crab. Only ever had two pictures.',
  tty: 'Cat made of text. Somebody is still typing.',
  pop: 'Balloon dog. The air goes where it likes.',
  cron: 'Wind-up frog. Runs down, then winds itself up.',
  patch: 'Rag elephant. Its patches keep changing.',
  freeze: 'Penguin in an ice cube. Not responding.',
  zed: 'Zombie hamster. One arm walks by itself.',
  wrap: 'Mummy duck. Comes undone at every corner.',
  bot: 'Sheep. Says it’s not a robot.',
  graph: 'Bear made of stars. Some lines lead to the wrong one.',
};
/** The groups on the page, in this order. Within a group: the order given here. */
const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'In the game', ids: CREATURES.map(c => c.id) },
  { title: 'New: skeletons', ids: ['bare', 'trace', 'retry', 'fetch', 'tar', 'phish'] },
  { title: 'New: ghosts, games and other variants', ids: ['daemon', 'bit', 'sprite', 'tty', 'pop', 'cron', 'patch', 'freeze', 'zed', 'wrap', 'bot', 'graph'] },
  { title: 'No animals', ids: ['java', 'kernel', 'socket', 'burn', 'cursor', 'caps', 'toast', 'cache', 'float', 'draft', 'volt', 'cookie', 'tick', 'brick', 'pin', 'floppy'] },
  { title: 'More animals', ids: ['undo', 'rex', 'cloud', 'tilt', 'meg', 'swipe', 'zip', 'crawl', 'fork', 'paste', 'boot', 'debug', 'skew', 'mono', 'byte', 'ping', 'beta', 'hang', 'sync', 'root'] },
];
const grouped = new Set(GROUPS.flatMap(g => g.ids));
GROUPS.push({ title: 'Earlier ideas', ids: Object.values(cast).map(c => c.id).filter(id => !grouped.has(id)) });
const animalOf = (id: string): Creature => Object.values(cast).find(c => c.id === id)!;

const MOVES = { dance: 'Dance', idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', slide: 'Wall slide', win: 'Win', die: 'Die' };

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let doing: keyof typeof MOVES = 'dance', glitch = GLITCH, time = 0;
const viewNow = (): View => ({ time, calm: calm.matches });

const paint = (g: CanvasRenderingContext2D, c: Creature, p: PlayerState): void =>
  frameOf(c, poseOf(p, viewNow(), c.legs, c.offset, { glitch })).paint(g, Math.round(p.x), Math.round(p.y), facingOf(p), c);

// ── Controls ──────────────────────────────────────────────────────────────

function choices<K extends string>(into: HTMLElement, options: Record<K, string>, current: NoInfer<K>, pick: (key: K) => void): (key: K) => void {
  const keys = Object.keys(options) as K[];
  const choose = (key: K) => { buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(keys[i] === key))); pick(key); };
  const buttons = keys.map(key => {
    const b = document.createElement('button');
    b.className = 'button';
    b.textContent = options[key];
    b.setAttribute('aria-pressed', String(key === current));
    b.onclick = e => { choose(key); giveKeysBack(e); };
    into.append(b);
    return b;
  });
  return choose;
}
const doNow = choices($('moves'), MOVES, doing, key => { doing = key; cards.forEach(c => { c.since = time; }); });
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

const W = 60, H = 50, FLOOR = 44, AT = 31;
function picture(w: number, h: number, floor: number, sun: [number, number, number]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  ditherField(canvas.getContext('2d')!, w, h, [COLOR.night, COLOR.plum, COLOR.crimson], (x, y) => {
    const inSun = Math.hypot(x - sun[0], y - sun[1]) < sun[2];
    return (y / floor) ** 2 * (inSun ? 1.15 : 0.45) + (inSun ? 0.35 : 0);
  });
  return canvas;
}
const sky = picture(W, H, FLOOR, [W / 2, FLOOR, 27]);

function block(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dx = 0, dy = 0): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    g.fillStyle = bayer((x + i + dx) & 7, (y + j + dy) & 7) < Math.min(0.9, (j + 2) / 24) ? COLOR.red : COLOR.orange;
    g.fillRect(x + i, y + j, 1, 1);
  }
}

const cards = GROUPS.flatMap(({ title, ids }) => {
  const heading = document.createElement('h2');
  heading.innerHTML = `${title} <small>${ids.length}</small>`;
  $('cast').append(heading);
  return ids.map(animalOf).map(animal => {
    const button = document.createElement('button');
    button.className = 'button animal';
    button.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><strong>${animal.name}</strong><small>${WHO[animal.id]}</small>`;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = e => { toggle(animal.id); giveKeysBack(e); };
    $('cast').append(button);
    const card = { animal, button, g: button.querySelector('canvas')!.getContext('2d')!, since: 0, travelled: 0, seen: true };
    // what is scrolled away doesn't have to move
    new IntersectionObserver(([entry]) => { card.seen = entry!.isIntersecting; }, { rootMargin: '100px' }).observe(button);
    return card;
  });
});

function drawCard(card: (typeof cards)[number], passed: number): void {
  const { g, animal: c } = card;
  // nobody starts at exactly the same moment
  const t = time - card.since + c.offset * 0.07, p = createPlayer({ x: 0, y: FLOOR - PLAYER_H });
  p.grounded = true;
  const speed = doing === 'walk' ? TUNING.walk : doing === 'run' ? TUNING.run : 0;
  card.travelled += speed * passed;
  const x = Math.round(card.travelled);
  g.drawImage(sky, 0, 0);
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
  if (doing === 'dance') return drawDanceOf(g, c, AT, p.y, 1, { time: t, calm: calm.matches }, glitch);
  if (doing === 'win') return drawWinOf(g, c, AT, p.y, t % 2.4, viewNow(), glitch);
  if (doing === 'die') {
    const at = t % 2;
    if (at > 0.6) return drawDeathOf(g, c, AT, p.y, at - 0.6, viewNow(), glitch);
  }
  if (doing === 'jump') {
    const at = (t % 1.5) / 0.8;
    if (at < 1) Object.assign(p, { grounded: false, y: p.y - Math.sin(at * Math.PI) * 11, vy: -Math.cos(at * Math.PI) * 260, vx: 40 });
    else p.landed = (at - 1) * 0.8;
  }
  if (speed) Object.assign(p, { x, vx: speed, running: doing === 'run' });
  g.save();
  g.translate(AT - Math.round(p.x), 0);
  paint(g, c, p);
  g.restore();
}

// ── The three on the ground ───────────────────────────────────────────────

interface Actor { id: string; p: PlayerState }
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
    const actor: Actor = { id, p: createPlayer({ x: 0, y: 0 }) };
    trio.push(actor);
    fit();
    trio.forEach(place);
  }
  active = at >= 0 ? Math.min(active, Math.max(0, trio.length - 1)) : trio.length - 1;
  show();
}
function show(): void {
  try { localStorage.setItem('dither-characters', JSON.stringify(trio.map(a => a.id))); } catch { /* private window */ }
  cards.forEach(c => c.button.setAttribute('aria-pressed', String(trio.some(a => a.id === c.animal.id))));
  stage.hidden = !trio.length;
  $('trio').replaceChildren(...trio.map((a, i) => {
    const b = document.createElement('button');
    b.className = 'button';
    b.innerHTML = `<span class="swatch" style="background:${animalOf(a.id).color}"></span>${i + 1} ${animalOf(a.id).name}`;
    b.setAttribute('aria-pressed', String(i === active));
    b.setAttribute('aria-label', `Move ${animalOf(a.id).name}`);
    b.onclick = e => { const byMouse = e.detail > 0; active = i; show(); if (!byMouse) ($('trio').children[i] as HTMLElement).focus(); };
    return b;
  }));
  if (trio.length) fit();
  say(trio.length
    ? '<span class="keys">A D or arrows to move, Space to jump, Shift to run, F to dance. Slide down walls, jump off them.</span>'
    : 'Pick the ones you want to keep, as many as you like. They show up here at game size.');
}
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
  if (e.code === DANCE_KEY && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) doNow(doing === 'dance' ? 'idle' : 'dance');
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
function move(a: Actor, keys: InputFrame): void {
  stepPlayer(a.p, keys, solids, solids.map(() => 0), { x: 0, y: 0 }, STEP);
}

function drawStage(): void {
  sg.drawImage(backdrop, 0, 0);
  trio.forEach((a, i) => {
    if (doing === 'dance' && moveOf(a.p) === 'idle') drawDanceOf(sg, animalOf(a.id), a.p.x, a.p.y, a.p.facing, viewNow(), glitch);
    else paint(sg, animalOf(a.id), a.p);
    if (i !== active || trio.length < 2) return;
    const x = Math.round(a.p.x) + 5, y = Math.round(a.p.y) - 17;
    sg.fillStyle = COLOR.gold;
    for (let k = 0; k < 3; k++) sg.fillRect(x - 2 + k, y + k, 5 - k * 2, 1);
  });
}

// ── Go ────────────────────────────────────────────────────────────────────

try {
  // it used to keep a color with each of them
  for (const entry of JSON.parse(localStorage.getItem('dither-characters') ?? '[]') as (string | string[])[]) {
    const id = String(Array.isArray(entry) ? entry[0] : entry);
    if (cards.some(c => c.animal.id === id) && !trio.some(a => a.id === id)) trio.push({ id, p: createPlayer({ x: 0, y: 0 }) });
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
  for (const card of cards) if (card.seen) drawCard(card, passed);
  if (!trio.length) return;
  owed += passed;
  while (owed >= STEP) { owed -= STEP; trio.forEach((a, i) => move(a, i === active ? input() : NOTHING)); }
  drawStage();
})(last);
