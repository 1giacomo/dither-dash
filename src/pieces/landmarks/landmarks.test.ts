import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, PLAYER_W, STEP } from '../../core/constants';
import type { Collider, InputFrame, World } from '../../core/types';
import { withTheme } from '../../design/theme';
import { LOOSE } from '../../generator/theme';
import { MAPS, mapById } from '../../maps';
import { createWorld, stepWorld } from '../../sim/world';
import { landmarksOf, PIECES } from '..';
import { LANDMARKS } from '.';

const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
const worldOn = (id: string): World => {
  const map = mapById(id);
  return createWorld({ mapId: id, seed: 1, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: landmarksOf(map) });
};
const parts = (w: World, i = 0): Collider[] => w.pieces[i]!.def.colliders(w.pieces[i]!);
const run = (w: World, seconds: number, input = IDLE): World => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepWorld(w, input); return w; };
/** Puts the player on one part of a landmark, as soon as it is there, and lets them land. */
function board(w: World, part = 0, i = 0): World {
  const find = () => parts(w, i).find(p => (p.part ?? 0) === part);
  for (let t = 0; t < 600 && !find(); t++) stepWorld(w, IDLE);
  const c = find()!;
  Object.assign(w.player, { x: c.x + c.w / 2 - PLAYER_W / 2, y: c.y - PLAYER_H, vx: 0, vy: 0 });
  for (let t = 0; t < 30 && w.player.groundPiece !== w.pieces[i]!.piece.id; t++) stepWorld(w, IDLE);
  return w;
}
/** Where a passenger gets to who does nothing but stand there, and whether they stay on. */
function ride(id: string, seconds: number, { part = 0, i = 0, after = 0 } = {}) {
  const w = board(run(worldOn(id), after), part, i), from = { ...w.player }, me = w.pieces[i]!.piece.id;
  let stayed = from.groundPiece === me, up = 0, left = 0, right = 0;
  for (let t = 0; t < seconds / STEP; t++) {
    stepWorld(w, IDLE);
    stayed &&= w.player.groundPiece === me;
    up = Math.max(up, from.y - w.player.y); left = Math.max(left, from.x - w.player.x); right = Math.max(right, w.player.x - from.x);
  }
  return { w, stayed, up, left, right };
}

describe('landmarks', () => {
  it('give every map a machine that no other map has', () => {
    for (const map of MAPS) {
      const own = LANDMARKS.filter(d => d.home === map.id);
      expect(own.length, map.id).toBeGreaterThan(0);
      for (const d of own) expect(map.landmarks?.some(l => l.type === d.type), `${d.type} on ${map.id}`).toBe(true);
      for (const l of map.landmarks ?? []) expect(own.some(d => d.type === l.type), `${l.type} belongs on ${map.id}`).toBe(true);
    }
  });
  it('are never strewn about like the other pieces', () => {
    expect(LOOSE.filter(d => d.home)).toEqual([]);
    expect(LOOSE.length).toBe(PIECES.length - LANDMARKS.length);
  });
  it('come as fresh copies, so that one level cannot change the next', () => {
    const [a, b] = [landmarksOf(mapById('first-snow')), landmarksOf(mapById('first-snow'))];
    a[0]!.params.drop = 99;
    expect(b[0]!.params.drop).not.toBe(99);
  });
  it('do no harm to anybody who waits at the start', () => {
    for (const map of MAPS) for (const start of map.starts) {
      const w = createWorld({ mapId: map.id, seed: 1, difficulty: 0, start, goal: map.goals[0]!, pieces: landmarksOf(map) });
      run(w, 20);
      expect(w.player.dead, `${map.id} ${start.col},${start.row}`).toBe(false);
    }
  });
});

describe('a passenger', () => {
  it('goes all the way round on the gondola lift', () => {
    const { stayed, up, right, left } = ride('first-snow', 8);
    expect(stayed).toBe(true);
    expect(up + left + right).toBeGreaterThan(8 * 16);
    expect(Math.max(left, right)).toBeGreaterThan(6 * 16);
  });
  it('keeps their cabin, inside and on the roof, when another one passes', () => {
    // two parts for each cabin: its floor, then its roof
    for (let part = 0; part < 8; part++) {
      const w = board(worldOn('first-snow'), part), seen = new Set<number>();
      for (let i = 0; i < 600; i++) { stepWorld(w, IDLE); seen.add(w.player.groundPart); }
      expect([...seen], `part ${part}`).toEqual([part]);
    }
  });
  it('is hoisted by the cranes, both of them', () => {
    for (const i of [0, 1]) {
      const { stayed, up, left, right } = ride('night-shift', 9, { i });
      expect(stayed, `crane ${i}`).toBe(true);
      expect(up).toBeGreaterThan(3 * 16);
      expect(left + right).toBeGreaterThan(16);
    }
  });
  it('crosses the pit on the roof of the train', () => {
    // the pit is in columns 13 to 17
    let across = false;
    for (let after = 0; after < 8; after += 0.5) {
      const w = run(worldOn('metro'), after);
      if (!parts(w).length || parts(w)[0]!.w < 60) continue;
      const { stayed, left, right } = ride('metro', 4, { after });
      across ||= stayed && left + right > 5 * 16;
    }
    expect(across).toBe(true);
  });
  it('flies with the saucer', () => {
    const { stayed, left, right } = ride('last-fragments', 5, { part: 1 });
    expect(stayed).toBe(true);
    expect(Math.max(left, right)).toBeGreaterThan(12 * 16);
  });
  it('marches along with the aliens', () => {
    const { stayed, right, left } = ride('insert-coin', 3);
    expect(stayed).toBe(true);
    expect(left + right).toBeGreaterThan(4 * 16);
  });
  it('is lifted by the foam', () => {
    const { up } = ride('sugar-rush', 6);
    expect(up).toBeGreaterThan(5 * 16);
  });
});

describe('machines that wait for somebody', () => {
  it('the balloon rises with a passenger and comes back for the next one', () => {
    const home = parts(worldOn('cloud-nine'))[0]!.y;
    expect(parts(run(worldOn('cloud-nine'), 5))[0]!.y).toBe(home);
    const { w, stayed, up } = ride('cloud-nine', 5);
    expect(stayed).toBe(true);
    expect(up).toBeGreaterThan(5 * 16);
    Object.assign(w.player, { x: 26 * 16, y: 11 * 16, vx: 0, vy: 0 });
    run(w, 12);
    expect(parts(w)[0]!.y).toBeCloseTo(home, 3);
  });
  it('the little tree shoots up under whoever stands on it, and is small again when alone', () => {
    const home = parts(worldOn('happy-trees'))[0]!.y, { w, stayed, up } = ride('happy-trees', 4);
    expect(stayed).toBe(true);
    expect(up).toBeGreaterThan(4 * 16);
    Object.assign(w.player, { x: 2 * 16, y: 11 * 16, vx: 0, vy: 0 });
    run(w, 10);
    expect(parts(w)[0]!.y).toBeCloseTo(home, 3);
  });
  it('the pan one stands on sinks, and the other one rises by as much', () => {
    const w = worldOn('pyramids'), before = parts(w).map(c => c.y);
    expect(before[0]).toBeCloseTo(before[1]!, 3);
    for (const part of [0, 1]) {
      const tipped = parts(run(board(worldOn('pyramids'), part), 2)).map(c => c.y), [down, up] = part ? [1, 0] : [0, 1];
      expect(tipped[down]! - before[down]!).toBeGreaterThan(16);
      expect(before[up]! - tipped[up]!).toBeCloseTo(tipped[down]! - before[down]!, 0);
    }
  });
  it('a glow cap throws far while it glows, less when it is dark, and recovers', () => {
    const jump = (w: World) => {
      const cap = parts(w)[0]!, from = cap.y - PLAYER_H;
      Object.assign(w.player, { x: cap.x + cap.w / 2 - PLAYER_W / 2, y: from - 6, vx: 0, vy: 60 });
      let top = 0;
      for (let i = 0; i < 90; i++) { stepWorld(w, IDLE); top = Math.max(top, from - w.player.y); if (top > 8 && w.player.vy > 0) break; }
      return top;
    };
    const w = worldOn('glow-caps'), first = jump(w), second = jump(w);
    expect(first).toBeGreaterThan(4 * 16);
    expect(second).toBeLessThan(first * 0.7);
    Object.assign(w.player, { x: 24, y: 13 * 16, vx: 0, vy: 0 });
    run(w, 6);
    expect(jump(w)).toBeCloseTo(first, 0);
  });
});

describe('light that carries', () => {
  it('only lit letters of the neon sign hold, and there is always one', () => {
    const w = worldOn('neon-roofs'), counts = new Set<number>(), lit = new Set<number>();
    for (let i = 0; i < 600; i++) {
      stepWorld(w, IDLE);
      const on = parts(w).filter(c => c.w > 0);
      counts.add(on.length);
      on.forEach(c => lit.add(c.part ?? 0));
    }
    expect(Math.min(...counts)).toBeLessThan(5);
    expect(lit.size).toBe(5);
  });
  it('the bridge of light runs from one side of the gap to the other', () => {
    const w = worldOn('first-light');
    let left = Infinity, right = 0, most = 0;
    for (let i = 0; i < 600; i++) {
      stepWorld(w, IDLE);
      const now = parts(w);
      for (const c of now) { left = Math.min(left, c.x); right = Math.max(right, c.x + c.w); }
      most = Math.max(most, now.reduce((n, c) => n + c.w, 0));
    }
    const mark = landmarksOf(mapById('first-light'))[0]!;
    expect(left).toBeLessThanOrEqual((mark.col + 1) * 16);
    expect(right).toBeGreaterThanOrEqual((mark.col + mark.cols - 1) * 16);
    expect(most).toBeLessThan(mark.cols * 16); // never the whole way at once
  });
  it('the saucer beams up whoever stands below it', () => {
    const w = worldOn('last-fragments'), hull = parts(w)[0]!;
    Object.assign(w.player, { x: hull.x + hull.w / 2 - PLAYER_W / 2, y: hull.y + 5 * 16, vx: 0, vy: 0 });
    let on = false;
    for (let i = 0; i < 240 && !on; i++) { stepWorld(w, IDLE); on = w.player.groundPiece === w.pieces[0]!.piece.id; }
    expect(on).toBe(true);
  });
});

/** A canvas that can only do what the game may do: whole boxes and pictures on whole pixels, nothing see-through. */
class Strict {
  fillStyle: unknown = '';
  drawn = 0;
  private x = 0; private y = 0;
  private readonly stack: [number, number][] = [];
  constructor(public width = 0, public height = 0) { Object.preventExtensions(this); }
  getContext(): this { return this; }
  createPattern(): string { return 'dither'; }
  beginPath(): void {}
  clip(): void {}
  rect(...box: [number, number, number, number]): void { this.whole(box); }
  save(): void { this.stack.push([this.x, this.y]); }
  restore(): void { [this.x, this.y] = this.stack.pop()!; }
  translate(x: number, y: number): void { this.x += x; this.y += y; }
  fillRect(...box: [number, number, number, number]): void { this.whole(box); if (box[2] < 0 || box[3] < 0) throw new Error(`Inside out: ${box}`); }
  drawImage(_from: Strict, ...n: number[]): void { if (n.length > 2 && (n[2] !== n[6] || n[3] !== n[7])) throw new Error('Pictures must not be scaled'); this.whole(n); }
  private whole(n: number[]): void { this.drawn++; if (![this.x, this.y, ...n].every(Number.isInteger)) throw new Error(`Not on whole pixels: ${n}`); }
}

describe('drawing landmarks', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => new Strict() }));
  afterEach(() => vi.unstubAllGlobals());
  for (const map of MAPS) it(`stays on whole pixels and leaves the world alone: ${map.name}`, () => withTheme(map.theme, () => {
    const w = board(worldOn(map.id));
    for (let i = 0; i < 40; i++) {
      run(w, 0.21);
      for (const calm of [false, true]) for (const rt of w.pieces) {
        const g = new Strict(512, 288), before = JSON.stringify(rt.state);
        rt.def.draw(g as unknown as CanvasRenderingContext2D, rt, { time: i * 0.37, calm });
        expect(g.drawn).toBeGreaterThan(0);
        expect(JSON.stringify(rt.state)).toBe(before);
      }
    }
  }));
});
