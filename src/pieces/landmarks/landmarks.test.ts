import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEIGHT, PLAYER_H, PLAYER_W, STEP, WIDTH } from '../../core/constants';
import type { Collider, InputFrame, World } from '../../core/types';
import { withTheme } from '../../design/theme';
import { LOOSE } from '../../generator/theme';
import { MAPS, mapById } from '../../maps';
import { createWorld, stepWorld } from '../../sim/world';
import { drawPiece, landmarksOf, PIECES } from '..';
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
    // and what closes the sky is only for the engine
    expect(LOOSE.length).toBe(PIECES.length - LANDMARKS.length - PIECES.filter(d => d.sky).length);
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
  it('is carried across by the rocks of the ring, as long as these are in front of the planet', () => {
    const w = board(run(worldOn('last-fragments'), 1)), from = w.player.x, part = w.player.groundPart;
    let far = 0;
    for (let i = 0; i < 600 && w.player.groundPiece === w.pieces[0]!.piece.id; i++) { stepWorld(w, IDLE); far = Math.max(far, w.player.x - from); }
    expect(far).toBeGreaterThan(4 * 16);
    expect(parts(w).some(c => c.part === part)).toBe(false); // it went behind, and let go
  });
  it('marches along with the aliens', () => {
    const { stayed, right, left } = ride('insert-coin', 3);
    expect(stayed).toBe(true);
    expect(left + right).toBeGreaterThan(4 * 16);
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

describe('the soda fountain', () => {
  const SODA = 0, HOLD = { ...IDLE, left: true };
  const ready = () => { const w = worldOn('sugar-rush'); return { w, bowl: parts(w, SODA)[0]!, high: w.pieces[SODA]!.piece.params.high! * 16 }; };
  /** px it throws one on, from the end of the stream. */
  const THROW = worldOn('sugar-rush').pieces[SODA]!.piece.params.throw! * 16;
  const pushes = (w: World) => !!w.pieces[SODA]!.def.force!(w.pieces[SODA]!, w.player, w);
  /** Falls into the stream at this height as soon as it is all the way up. Returns how far above its end the feet get. */
  function fall(up: number, side = 0, input = IDLE) {
    const { w, bowl, high } = ready(), x = bowl.x + bowl.w / 2 - PLAYER_W / 2, hang = () => Object.assign(w.player, { x: x + side, y: bowl.y - high - PLAYER_H + 1, vx: 0, vy: 0 });
    for (hang(); !pushes(w); hang()) stepWorld(w, IDLE);
    Object.assign(w.player, { x: x + side, y: bowl.y - up - PLAYER_H, vx: 0, vy: 200 });
    let top = Infinity;
    for (let i = 0; i < 90 && !w.player.dead; i++) { stepWorld(w, input); top = Math.min(top, w.player.y + PLAYER_H); if (w.player.vy > 0 && top < bowl.y - high) break; }
    return { over: bowl.y - high - top, drift: w.player.x - x - side };
  }
  it('throws up whoever touches the stream, no matter where, and further than its end', () => {
    for (const up of [8, 40, 70, 100]) expect(fall(up).over, `${up} px above the bowl`).toBeGreaterThan(THROW - 4);
    for (const side of [-16, 16]) expect(fall(60, side).over, `${side} px beside the middle`).toBeGreaterThan(THROW - 4);
  });
  it('leaves steering to the player', () => {
    expect(fall(60).drift).toBe(0);
    expect(fall(60, 0, HOLD).drift).toBeLessThan(-2 * 16);
  });
  it('pushes exactly where it is drawn, and only while it runs', () => {
    const { w, bowl, high } = ready(), mid = bowl.x + bowl.w / 2;
    let quiet = 0, wet = 0;
    for (let i = 0; i < 600; i++) {
      stepWorld(w, IDLE);
      Object.assign(w.player, { x: mid - PLAYER_W / 2, y: bowl.y - PLAYER_H, vx: 0, vy: 0 });
      if (pushes(w)) wet++; else quiet++;
      w.player.y = bowl.y - high - PLAYER_H - 1;
      expect(pushes(w)).toBe(false);
      w.player.y = bowl.y - 40;
      w.player.x = mid - 12 - PLAYER_W;
      expect(pushes(w)).toBe(false);
      w.player.x = mid + 12;
      expect(pushes(w)).toBe(false);
    }
    expect(quiet).toBeGreaterThan(200);
    expect(wet).toBeGreaterThan(200);
  });
  it('lifts off whoever waits in the bowl, and catches them again', () => {
    const { w, bowl, high } = ready();
    Object.assign(w.player, { x: bowl.x + bowl.w / 2 - PLAYER_W / 2, y: bowl.y - PLAYER_H, vx: 0, vy: 0 });
    let top = Infinity;
    for (let i = 0; i < 1200; i++) { stepWorld(w, IDLE); top = Math.min(top, w.player.y + PLAYER_H); }
    expect(w.player.dead).toBe(false);
    expect(bowl.y - high - top).toBeGreaterThan(THROW);
  });
});

describe('light that carries', () => {
  it('only lit letters of the neon sign hold, and they come on from the bottom up', () => {
    const w = worldOn('neon-roofs'), since = new Map<number, number>();
    let before = new Set(parts(w).map(c => c.part));
    for (let i = 0; i < 900; i++) {
      stepWorld(w, IDLE);
      const now = new Set(parts(w).map(c => c.part));
      for (const part of now) if (!before.has(part)) since.set(part, i);
      before = now;
    }
    const round = (2.5 + 3 * 0.5 + 0.6) * 60, after = (a: number, b: number) => (since.get(b)! - since.get(a)! + 4 * round) % round;
    for (const [one, next] of [[3, 2], [2, 1], [1, 0]] as const) expect(after(one, next), `letter ${next} after ${one}`).toBeCloseTo(30, -1);
    expect(parts(w).length).toBeLessThanOrEqual(4);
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
});

describe('a computer that hangs', () => {
  it('leaves copies of the window behind, which are stairs until they go, the oldest first', () => {
    const w = worldOn('not-responding'), gone: number[] = [];
    let most = 0, before = parts(w).map(c => c.part);
    for (let i = 0; i < 420; i++) {
      stepWorld(w, IDLE);
      const now = parts(w), ids = now.map(c => c.part), steps = now.filter(c => c.part).map(c => c.y);
      most = Math.max(most, steps.length);
      for (let k = 1; k < steps.length; k++) expect(Math.abs(steps[k]! - steps[k - 1]!)).toBeLessThan(2 * 16);
      gone.push(...before.filter(p => p && !ids.includes(p)));
      before = ids;
    }
    expect(most).toBeGreaterThanOrEqual(6);
    expect(gone.slice(0, most)).toEqual([...gone.slice(0, most)].sort((a, b) => a - b));
  });
  it('takes a passenger along, all the way up', () => {
    const { up, right } = ride('not-responding', 4);
    expect(up).toBeGreaterThan(7 * 16);
    expect(right).toBeGreaterThan(7 * 16);
  });
});

describe('the giant', () => {
  const middleOf = (w: World) => Math.floor(w.pieces[0]!.piece.cols);
  it('lifts whoever lies on his belly with every breath, and never pushes them off', () => {
    const w = board(worldOn('do-not-wake'), middleOf(worldOn('do-not-wake'))), heights: number[] = [];
    for (let i = 0; i < 480; i++) { stepWorld(w, IDLE); heights.push(w.player.y); expect(w.player.groundPiece, `tick ${i}`).toBe(w.pieces[0]!.piece.id); }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(3 * 16);
  });
  it('sneezes at every fifth breath, and that throws much further than a jump', () => {
    const w = board(worldOn('do-not-wake'), middleOf(worldOn('do-not-wake')));
    const { y } = w.player;
    let sneezes = 0, top = Infinity;
    for (let i = 0; i < 5 * 2 * 60; i++) { // five breaths of two seconds
      if (stepWorld(w, IDLE).some(e => e.type === 'bounce')) sneezes++;
      top = Math.min(top, w.player.y);
      expect(w.player.dead).toBe(false);
    }
    expect(sneezes).toBe(1);
    expect(y - top).toBeGreaterThan(6 * 16);
  });
});

describe('the tide', () => {
  const LOW = 6; // s, until the sea has gone for the first time
  const wet = (w: World) => parts(w).find(c => c.kind === 'hazard');
  it('leaves for long enough to run across the harbour, and comes back', () => {
    const w = worldOn('low-tide');
    let dry = 0, longest = 0, high = Infinity;
    for (let i = 0; i < 1500; i++) { stepWorld(w, IDLE); dry = wet(w) ? 0 : dry + 1; longest = Math.max(longest, dry); high = Math.min(high, wet(w)?.y ?? Infinity); }
    expect(longest * STEP).toBeGreaterThan(3);
    // up to just below the first start
    expect(high).toBeLessThan((mapById('low-tide').starts[0]!.row + 5) * 16);
  });
  it('lifts the boats and their passengers, who stay dry', () => {
    for (const part of [0, 1]) {
      const { w, stayed, up } = ride('low-tide', 24, { part, after: LOW });
      expect(stayed, `boat ${part}`).toBe(true);
      expect(up).toBeGreaterThan(6 * 16);
      expect(w.player.dead).toBe(false);
    }
  });
  it('is the end of anybody who is still down there', () => {
    const w = run(worldOn('low-tide'), LOW);
    expect(wet(w)).toBeUndefined();
    Object.assign(w.player, { x: 18 * 16, y: 20 * 16 - PLAYER_H, vx: 0, vy: 0 });
    run(w, 3);
    expect(w.player.dead).toBe(false);
    run(w, 5);
    expect(w.player.dead).toBe(true);
  });
});

describe('the paternoster', () => {
  it('goes round for ever with a passenger who never gets out', () => {
    const { stayed, up, right, w } = ride('grand-hotel', 20);
    expect(stayed).toBe(true);
    expect(up).toBeGreaterThan(5 * 16);
    expect(right).toBeGreaterThan(2 * 16);
    expect(w.player.dead).toBe(false);
  });
  it('passes every floor on its way', () => {
    const w = worldOn('grand-hotel'), seen = new Set<number>(), floors = [176, 272];
    for (let i = 0; i < 600; i++) { stepWorld(w, IDLE); for (const c of parts(w)) for (const f of floors) if (Math.abs(c.y - f) < 2) seen.add(f); }
    expect([...seen].sort((a, b) => a - b)).toEqual(floors);
  });
});

describe('the washing lines', () => {
  it('carry somebody over the yard and one floor up', () => {
    for (const i of [0, 1]) {
      const { stayed, up, left, right, w } = ride('laundry-day', 15, { i, after: 5 });
      expect(stayed, `line ${i}`).toBe(true);
      expect(up).toBeGreaterThan(2 * 16);
      expect(left + right).toBeGreaterThan(8 * 16);
      expect(w.player.dead).toBe(false);
    }
  });
});

describe('the lighthouse', () => {
  it('lights one rock after the other, and none of them stays', () => {
    const w = worldOn('lights-out'), rocks = 9, first: number[] = [], dark = new Set<number>();
    for (let i = 0; i < 660; i++) {
      stepWorld(w, IDLE);
      const lit = parts(w).map(c => c.part).filter(p => p < rocks);
      expect(lit.length).toBeLessThan(rocks);
      for (const p of lit) if (!first.includes(p)) first.push(p);
      for (let p = 0; p < rocks; p++) if (!lit.includes(p)) dark.add(p);
    }
    expect(first.length).toBe(rocks);
    expect(dark.size).toBe(rocks);
  });
  it('lets go of whoever is still on a rock when it gets dark', () => {
    const w = board(worldOn('lights-out'), 4);
    run(w, 4);
    expect(w.player.groundPart === 4 && w.player.groundPiece === w.pieces[0]!.piece.id && !w.player.dead && parts(w).some(c => c.part === 4)).toBe(false);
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
        const g = new Strict(WIDTH, HEIGHT), before = JSON.stringify(rt.state);
        drawPiece(g as unknown as CanvasRenderingContext2D, rt, { time: i * 0.37, calm });
        expect(g.drawn).toBeGreaterThan(0);
        expect(JSON.stringify(rt.state)).toBe(before);
      }
    }
  }));
  it('falls back in drops, also when the game has been open for a long time: the fountain', () => withTheme(mapById('sugar-rush').theme, () => {
    const [soda] = worldOn('sugar-rush').pieces, after = (time: number) => {
      const g = new Strict(WIDTH, HEIGHT);
      soda!.def.draw(g as unknown as CanvasRenderingContext2D, soda!, { time, calm: false });
      return g.drawn;
    };
    // its pattern comes back every nine seconds
    for (const time of [0.5, 1, 2.5]) expect(after(time + 900)).toBe(after(time));
  }));
});
