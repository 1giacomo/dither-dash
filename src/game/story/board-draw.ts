import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../../core/constants';
import type { CharacterDef, MapDef, PlayerState, View } from '../../core/types';
import { bayer, ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { setTheme, T, withTheme } from '../../design/theme';
import { baseAt, mapById } from '../../maps';
import { pieceDef } from '../../pieces';
import { createPlayer } from '../../sim/world';
import { DOT, FRAME, type Journey, type Land, type Place, type Walker } from './board';
import { box, drawMedal, MEDAL_SIZE, rimmed } from './draw';
import { limitOf, medalFor, MEDALS, seconds, tenths, type Medal } from './medals';
import type { Best } from './records';
import { ticksOf, type Run, type Stage } from './stage';

const canvas = (w: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
};

// ── Small pictures ────────────────────────────────────────────────────────

const pictures = new Map<string, HTMLCanvasElement>();
/** A level, one dot per tile: what holds, what hurts, what moves you, and the flag. */
export function pictureOf({ id, level }: Stage): HTMLCanvasElement {
  const known = pictures.get(id);
  if (known) return known;
  const map = mapById(level.mapId), g = canvas(COLS * DOT, ROWS * DOT);
  const dot = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x * DOT), Math.round(y * DOT), Math.max(1, Math.round(w * DOT)), Math.max(1, Math.round(h * DOT)));
  };
  withTheme(map.theme, () => {
    dot(0, 0, COLS, ROWS, T.sky[0]);
    ditherRect(g, { x: 0, y: ROWS * DOT / 2, w: COLS * DOT, h: ROWS * DOT / 2 }, T.sky[1], 0.5);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const tile = baseAt(map, c, r), top = r > 0 && baseAt(map, c, r - 1) === '.';
      if (tile === '.') continue;
      dot(c, r, 1, 1, tile === '~' ? (top && c % 2 ? T.voidSpark : T.void) : top ? T.edge : T.mid);
    }
    for (const p of level.pieces) {
      const { role } = pieceDef(p.type);
      dot(p.col, p.row, p.cols, p.rows, role === 'hazard' ? COLOR.red : role === 'gadget' ? COLOR.gold : role === 'power' ? COLOR.power : T.edge);
    }
    dot(level.start.col, level.start.row, 1, 1, COLOR.ink);
    dot(level.goal.col, level.goal.row - 1, 1, 2, COLOR.gold);
  });
  pictures.set(id, g.canvas);
  return g.canvas;
}

// ── The land behind it ────────────────────────────────────────────────────

/** px in which one world turns into the next. */
const MIX = 40;
const lands = new Map<string, HTMLCanvasElement>();
/** The world's own backdrop. It begins a little before its place and lets the one before shine through there. */
function landOf(map: MapDef, w: number): HTMLCanvasElement {
  const key = `${map.id}/${w}`;
  let done = lands.get(key);
  if (done) return done;
  const g = canvas(w + MIX, HEIGHT), whole = canvas(WIDTH, HEIGHT);
  withTheme(map.theme, () => { map.backdrop(whole); map.scene?.(whole, { time: 2, calm: true }); });
  // the middle of the picture, and again from its start when the world is wider than the screen
  const from = Math.max(0, Math.round((WIDTH - w - MIX) / 2));
  for (let x = -from; x < w + MIX; x += WIDTH) g.drawImage(whole.canvas, x, 0);
  for (let x = 0; x < MIX; x++) for (let y = 0; y < HEIGHT; y++) if (bayer(x & 7, y & 7) > (x + 0.5) / MIX) g.clearRect(x, y, 1, 1);
  lands.set(key, done = g.canvas);
  return done;
}

// ── The board ─────────────────────────────────────────────────────────────

/** What there is to know about one place. */
export interface PlaceState { run: Run | null; open: boolean; best: Best }
export interface Today { day: number; month: string; run: Run | null; best: Best; stage: Stage | null; /** Somebody is waiting for it. */ building: boolean }
export interface BoardPicture {
  journey: Journey;
  walker: Walker;
  states: readonly PlaceState[];
  /** The left edge of the picture, in px of the journey. */
  camera: number;
  character: CharacterDef;
  today: Today;
  /** The calendar is chosen instead of a place. */
  onToday: boolean;
  /** Draws the line about keys, centred. */
  keys(cx: number, y: number): void;
}

/** The leaf of the calendar in the top right corner. */
export const LEAF = { x: WIDTH - 45, y: 8, w: 36, h: 40 };
/** The strip with all levels at the bottom, and the panel above it. */
const STRIP = { h: 15 }, PANEL = { h: 31 };

const medalOf = (stage: Stage, run: Run | null): Medal | null => run && medalFor(run.ticks, ticksOf(stage.level.proof ?? []));
const DOTS: Record<Medal, string> = { bronze: '#c9723f', silver: '#b9c0d0', gold: COLOR.gold };

/** Where the dots of the strip are: one for each level, with a gap between worlds. */
export function stripOf({ places }: Journey): { x: number; w: number }[] {
  const gaps = places[places.length - 1]?.world ?? 0, room = WIDTH - 24, each = Math.max(2, Math.min(6, Math.floor((room - gaps * 4) / Math.max(1, places.length))));
  const wide = places.length * each + gaps * 4, left = Math.round((WIDTH - wide) / 2);
  return places.map((p, i) => ({ x: left + i * each + p.world * 4, w: each }));
}

export function drawBoard(g: CanvasRenderingContext2D, b: BoardPicture, view: View): void {
  const { journey, walker, camera, states } = b, left = Math.round(camera);
  g.fillStyle = COLOR.night;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const seen = (x: number, w: number) => x + w > left && x < left + WIDTH;
  journey.lands.forEach((land, i) => { if (seen(land.x - MIX, land.w + MIX)) drawLand(g, land, i, left); });
  // the way first, so that it runs behind the pictures
  journey.places.forEach((p, i) => {
    const next = journey.places[i + 1];
    if (next && seen(p.box.x, next.box.x + next.box.w - p.box.x)) drawWay(g, p, next, left, states[i + 1]!.open, view);
  });
  journey.places.forEach((p, i) => { if (seen(p.box.x - 8, p.box.w + 16)) drawPlace(g, p, states[i]!, left, i === walker.goal && !b.onToday, view); });
  setTheme(mapById(journey.places[walker.at]!.stage.level.mapId).theme);
  drawWalker(g, b, left, view);
  drawToday(g, b.today, b.onToday, view);
  drawTitle(g, b);
  drawInfo(g, b);
  drawStrip(g, b, view);
}

function drawLand(g: CanvasRenderingContext2D, land: Land, index: number, left: number): void {
  const map = mapById(land.world.mapId), picture = landOf(map, land.w);
  // nothing lies before the first one
  if (!index) g.drawImage(picture, MIX, 0, land.w, HEIGHT, land.x - left, 0, land.w, HEIGHT);
  else g.drawImage(picture, land.x - MIX - left, 0);
}

/** Small stones from one place to the next. */
function drawWay(g: CanvasRenderingContext2D, a: Place, b: Place, left: number, open: boolean, view: View): void {
  setTheme(mapById(a.stage.level.mapId).theme);
  const x0 = a.box.x + a.box.w, y0 = a.box.y + 4, x1 = b.box.x, y1 = b.box.y + 4, n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 8));
  for (let i = 1; i < n; i++) {
    const t = i / n, x = Math.round(x0 + (x1 - x0) * t) - 1 - left, y = Math.round(y0 + (y1 - y0) * t);
    const lit = open && (view.calm || Math.floor(view.time * 6) % (n + 3) !== i);
    g.fillStyle = T.outline; g.fillRect(x - 1, y - 1, 5, 4);
    g.fillStyle = open ? (lit ? T.edge : COLOR.ink) : T.dark; g.fillRect(x, y, 3, 2);
  }
}

function drawPlace(g: CanvasRenderingContext2D, { stage, nr, box: r }: Place, { run, open }: PlaceState, left: number, here: boolean, view: View): void {
  setTheme(mapById(stage.level.mapId).theme);
  const x = r.x - left, { y, w, h } = r, medal = medalOf(stage, run);
  g.fillStyle = T.outline; g.fillRect(x - 1, y - 1, w + 2, h + 3);
  // the frame turns into the metal that was won here
  g.fillStyle = medal ? DOTS[medal] : run ? T.edge : open ? T.line : T.dark; g.fillRect(x, y, w, h);
  // and its top is something to stand on, like everywhere else
  g.fillStyle = medal ? DOTS[medal] : open ? T.edge : T.dark; g.fillRect(x, y, w, FRAME);
  g.drawImage(pictureOf(stage), x + FRAME, y + FRAME);
  if (!open) ditherRect(g, { x: x + FRAME, y: y + FRAME, w: w - 2 * FRAME, h: h - 2 * FRAME }, COLOR.night, 0.75);
  if (medal) drawMedal(g, x + w - 6, y + h - 6, medal);
  else if (run) { g.fillStyle = T.outline; g.fillRect(x + w - 5, y + h - 5, 7, 7); g.fillStyle = COLOR.ink; for (const [dx, dy] of [[0, 2], [1, 3], [2, 2], [3, 1], [4, 0]] as const) g.fillRect(x + w - 4 + dx, y + h - 3 + dy, 1, 2); }
  rimmed(g, `${nr}`, x + 1, y + h + 7, here ? COLOR.gold : open ? COLOR.ink : COLOR.dim);
  if (here) corners(g, x - 4, y - 4, w + 8, h + 8, view);
}

function corners(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, view: View): void {
  const out = view.calm ? 0 : Math.round(Math.sin(view.time * 5)), [x0, y0, x1, y1] = [x - out, y - out, x + w - 1 + out, y + h - 1 + out];
  for (const [color, by] of [[T.outline, 1], [COLOR.gold, 0]] as const) {
    g.fillStyle = color;
    for (const [cx, dx] of [[x0, 1], [x1, -1]] as const) for (const [cy, dy] of [[y0, 1], [y1, -1]] as const) {
      g.fillRect(dx > 0 ? cx - by : cx - 4 - by, cy - by, 5 + 2 * by, 1 + 2 * by);
      g.fillRect(cx - by, dy > 0 ? cy - by : cy - 4 - by, 1 + 2 * by, 5 + 2 * by);
    }
  }
}

function drawWalker(g: CanvasRenderingContext2D, { walker, character, onToday }: BoardPicture, left: number, view: View): void {
  const { x, y, rise } = walker.pos, air = walker.moving;
  const p: PlayerState = {
    ...createPlayer({ x: Math.round(x) - left, y: Math.round(y) }), facing: walker.facing,
    grounded: !air, vx: air ? walker.facing * 120 : 0, vy: air ? Math.max(-200, Math.min(200, rise)) : 0, running: air,
  };
  g.save();
  character.draw(g, p, view);
  g.restore();
  // wherever you are, you see where you are
  if (onToday || air) return;
  const up = view.calm ? 0 : Math.round(Math.sin(view.time * 6)), cx = Math.round(p.x + PLAYER_W / 2), top = p.y - PLAYER_H + 1 + up;
  for (let i = 0; i < 4; i++) { g.fillStyle = COLOR.night; g.fillRect(cx - 4 + i, top + i, 9 - 2 * i, 2); g.fillStyle = COLOR.gold; if (i < 3) g.fillRect(cx - 3 + i, top + i, 7 - 2 * i, 1); }
}

/** Today's level hangs there as the leaf of a calendar. */
function drawToday(g: CanvasRenderingContext2D, { day, month, run, stage }: Today, here: boolean, view: View): void {
  const { x, y, w, h } = LEAF;
  g.fillStyle = T.outline; g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = COLOR.ink; g.fillRect(x, y, w, h);
  g.fillStyle = COLOR.red; g.fillRect(x, y, w, 10);
  drawText(g, month, x + w / 2, y + 3, COLOR.ink, 1, 'center');
  drawText(g, `${day}`, x + w / 2, y + 15, COLOR.night, 3, 'center');
  const medal = stage && medalOf(stage, run);
  if (medal) drawMedal(g, x + w - 8, y + h - 8, medal); else drawText(g, 'today', x + w / 2, y + h - 7, COLOR.crimson, 1, 'center');
  if (here) corners(g, x - 4, y - 4, w + 8, h + 8, view);
}

function drawTitle(g: CanvasRenderingContext2D, { journey, walker, states }: BoardPicture): void {
  const { world } = journey.places[walker.goal]!, land = journey.lands[world]!, name = land.world.name;
  const mine = journey.places.slice(land.from, land.to + 1).map((p, i) => medalOf(p.stage, states[land.from + i]!.run));
  const gold = mine.filter(m => m === 'gold').length, text = `${gold}/${mine.length}`, w = Math.max(textWidth(name, 2), textWidth(text) + MEDAL_SIZE + 4) + 12;
  box(g, 6, 6, w, 32);
  drawText(g, name, 12, 11, COLOR.ink, 2);
  drawMedal(g, 11, 25, 'gold');
  drawText(g, text, 24, 27, COLOR.dim);
}

/** What waits here: the name, the medals and their times, your best, and the best there is. */
function drawInfo(g: CanvasRenderingContext2D, b: BoardPicture): void {
  const i = b.walker.goal, place = b.journey.places[i]!, { today } = b;
  const stage = b.onToday ? today.stage : place.stage, { run, open, best } = b.onToday ? { run: today.run, open: true, best: today.best } : b.states[i]!;
  const y = HEIGHT - STRIP.h - PANEL.h, name = b.onToday ? 'The level of the day' : place.stage.name;
  g.fillStyle = COLOR.night; g.fillRect(0, y, WIDTH, PANEL.h);
  g.fillStyle = COLOR.line; g.fillRect(0, y, WIDTH, 1);
  drawText(g, name, 12, y + 7, open ? COLOR.ink : COLOR.dim, 2);
  if (!open) { drawText(g, 'opens when you have beaten more of the levels before it', 12, y + 21, COLOR.dim); return; }
  const par = stage ? ticksOf(stage.level.proof ?? []) : 0, have = run && par ? MEDALS.indexOf(medalFor(run.ticks, par)!) : -1;
  let x = 12;
  if (par) MEDALS.forEach((m, n) => {
    const time = tenths(limitOf(m, par));
    drawMedal(g, x, y + 19, m, 1, n <= have);
    drawText(g, time, x + 12, y + 21, n <= have ? COLOR.ink : COLOR.dim);
    x += 12 + textWidth(time) + 10;
  }); else drawText(g, today.building ? 'being built ...' : 'the same for everybody, new every day', 12, y + 21, COLOR.dim);
  if (run) { const text = `you ${seconds(run.ticks)}`; drawText(g, text, x + 6, y + 21, COLOR.gold); x += textWidth(text) + 16; }
  if (par && best.who !== 'You') drawText(g, `WR ${best.who} ${seconds(best.ticks)}`, x + 6, y + 21, COLOR.dim);
  else if (par) drawText(g, 'WR', x + 6, y + 21, COLOR.gold);
  b.keys(WIDTH - 12, y + 11);
}

/** All levels as a row of dots. It slowly turns gold. */
function drawStrip(g: CanvasRenderingContext2D, { journey, walker, states }: BoardPicture, view: View): void {
  const y = HEIGHT - STRIP.h, dots = stripOf(journey);
  g.fillStyle = COLOR.night; g.fillRect(0, y, WIDTH, STRIP.h);
  journey.places.forEach((p, i) => {
    const { run, open } = states[i]!, medal = medalOf(p.stage, run), { x, w } = dots[i]!, here = i === walker.at;
    g.fillStyle = medal ? DOTS[medal] : run ? COLOR.ink : open ? COLOR.dim : COLOR.line;
    g.fillRect(x, y + 6, w - 1, run || here ? 5 : 3);
    if (here && (view.calm || Math.floor(view.time * 3) % 3)) { g.fillStyle = COLOR.gold; g.fillRect(x - 1, y + 2, w + 1, 1); g.fillRect(x, y + 3, w - 1, 1); }
  });
}

/** Px of the journey at the left edge of the screen, so that this place is in the middle. */
export const cameraFor = ({ places, w }: Journey, at: number): number => {
  const { box: r } = places[at]!;
  return w <= WIDTH ? Math.round((w - WIDTH) / 2) : Math.max(0, Math.min(w - WIDTH, r.x + r.w / 2 - WIDTH / 2));
};

/** Which place is at this spot of the screen? −1 = none. */
export function placeAt({ places }: Journey, camera: number, x: number, y: number): number {
  const wx = x + Math.round(camera);
  return places.findIndex(({ box: r }) => wx >= r.x - 4 && wx < r.x + r.w + 4 && y >= r.y - TILE && y < r.y + r.h + 10);
}
/** The same for the strip at the bottom. */
export function dotAt(journey: Journey, x: number, y: number): number {
  if (y < HEIGHT - STRIP.h) return -1;
  return stripOf(journey).findIndex(d => x >= d.x - 1 && x < d.x + d.w);
}
export const onLeaf = (x: number, y: number): boolean => x >= LEAF.x - 4 && x < LEAF.x + LEAF.w + 4 && y >= LEAF.y - 4 && y < LEAF.y + LEAF.h + 4;
