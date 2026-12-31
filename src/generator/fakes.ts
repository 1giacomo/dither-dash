/** Pieces and maps for the tests only. Imports neither maps nor pieces, because it stands in for them. */
import { COLS, ROWS, TILE } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import type { MapDef, PieceDef } from '../core/types';
import { SUNSET } from '../design/theme';
import { box, ownTiles, param } from '../pieces/kit';

const nothing = () => {};
const PHASE = { key: 'phase', label: 'Offset', min: 0, max: 0.9, step: 0.1, default: 0 };

/** Rides to the side and back. */
const mover: PieceDef<{ t: number; x: number; v: number }> = {
  type: 'fake.mover', name: 'Mover', role: 'support', danger: 0.1, size: { cols: 2, rows: 1 },
  params: [{ key: 'way', label: 'Distance', min: 2, max: 5, step: 1, default: 3 }, PHASE],
  reach: p => ({ ...pieceRect(p), w: (p.cols + param(p, 'way', 3)) * TILE }),
  create: p => ({ t: param(p, 'phase', 0) * 4, x: 0, v: 0 }),
  step: (rt, dt) => {
    const way = param(rt.piece, 'way', 3) * TILE, before = rt.state.x;
    rt.state.t += dt;
    rt.state.x = (way * (1 - Math.cos((rt.state.t / 4) * 2 * Math.PI))) / 2;
    rt.state.v = (rt.state.x - before) / dt;
  },
  colliders: rt => { const r = pieceRect(rt.piece); return [box({ ...r, x: r.x + rt.state.x, h: 6 }, 'oneway', { vx: rt.state.v })]; },
  draw: nothing,
};

/** Gives way half a second after it is stepped on, and comes back. */
const crumbler: PieceDef<{ left: number; gone: boolean }> = {
  type: 'fake.crumbler', name: 'Crumbler', role: 'support', danger: 0.25, size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  reach: ownTiles,
  create: () => ({ left: 0, gone: false }),
  step: (rt, dt) => {
    const s = rt.state;
    if (s.left <= 0) return;
    s.left -= dt;
    if (s.left > 0) return;
    s.gone = !s.gone;
    s.left = s.gone ? 2 : 0;
  },
  onContact: (rt, contact) => { if (contact.side === 'bottom' && !rt.state.gone && rt.state.left <= 0) rt.state.left = 0.5; },
  colliders: rt => (rt.state.gone ? [] : [box({ ...pieceRect(rt.piece), h: 6 }, 'oneway')]),
  draw: nothing,
};

/** Deadly every other second. */
const blinker: PieceDef<{ t: number }> = {
  type: 'fake.blinker', name: 'Blinker', role: 'hazard', danger: 0.4, size: { cols: 1, rows: 2 }, maxSize: { cols: 2, rows: 3 },
  params: [PHASE],
  reach: ownTiles,
  create: p => ({ t: param(p, 'phase', 0) * 2 }),
  step: (rt, dt) => { rt.state.t = (rt.state.t + dt) % 2; },
  colliders: rt => (rt.state.t < 1 ? [box(pieceRect(rt.piece), 'hazard', { round: true })] : []),
  draw: nothing,
};

const trampoline: PieceDef = {
  type: 'fake.trampoline', name: 'Trampoline', role: 'gadget', danger: 0.05, size: { cols: 2, rows: 1 }, needsSurface: true,
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => { const r = pieceRect(rt.piece); return [box({ ...r, y: r.y + 8, h: 8 }, 'solid', { bounce: 430 })]; },
  draw: nothing,
};

const wind: PieceDef = {
  type: 'fake.wind', name: 'Wind', role: 'gadget', danger: 0.1, size: { cols: 3, rows: 3 },
  reach: ownTiles,
  create: () => ({}),
  colliders: () => [],
  force: (rt, p) => (overlaps(pieceRect(rt.piece), { x: p.x, y: p.y, w: 10, h: 14 }) ? { x: 0, y: -500 } : null),
  draw: nothing,
};

/** Holds on to whoever stands on it, and to nobody else. */
const glue: PieceDef = {
  type: 'fake.glue', name: 'Glue', role: 'gadget', danger: 0.1, size: { cols: 3, rows: 1 }, maxSize: { cols: 6, rows: 1 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  force: (rt, p) => (p.grounded && p.groundPiece === rt.piece.id ? { x: -p.vx * 40, y: 0 } : null),
  draw: nothing,
};

/** Lends a second jump: press jump in the air while touching it. */
const airJump: PieceDef<{ kick: boolean }> = {
  type: 'fake.airjump', name: 'Air jump', role: 'gadget', danger: 0, size: { cols: 1, rows: 1 },
  reach: ownTiles,
  create: () => ({ kick: false }),
  colliders: () => [],
  step: (rt, _dt, { player: p }) => {
    rt.state.kick = !p.grounded && p.coyote <= 0 && p.buffer > 0 && overlaps(pieceRect(rt.piece), { x: p.x, y: p.y, w: 10, h: 14 });
  },
  force: (rt, p) => (rt.state.kick ? { x: 0, y: (-260 - p.vy) * 60 } : null),
  draw: nothing,
};

export const FAKE_SUPPORTS: PieceDef<any>[] = [mover, crumbler];
export const FAKE_HAZARDS: PieceDef<any>[] = [blinker];
export const FAKE_GADGETS: PieceDef<any>[] = [trampoline, wind, glue, airJump];

const E = '.'.repeat(COLS), V = '~'.repeat(COLS);
/** They were drawn for a smaller screen: whatever is at its edge goes on to the edge of this one. */
const filled = (base: string[]): string[] => Array.from({ length: ROWS }, (_, r) => (base[r] ?? base.at(-1)!)).map(row => row.padEnd(COLS, row.at(-1)));
const map = (id: string, base: string[], starts: MapDef['starts'], goals: MapDef['goals']): MapDef =>
  ({ id, name: id, base: filled(base), starts, goals, theme: SUNSET, backdrop: nothing });

export const FAKE_MAPS: MapDef[] = [
  map('fake-leftwards', [...Array<string>(10).fill(E), '#######.........................', '#######.........................', '#######..................#######',
    '#######..................#######', '#######..................#######', '#######..................#######', '#######..................#######', '#######~~~~~~~~~~~~~~~~~~#######'],
  [{ col: 30, row: 11 }, { col: 28, row: 11 }], [{ col: 1, row: 9 }, { col: 3, row: 9 }]),
  map('fake-up', [...Array<string>(4).fill(E), '.....................######.....', '.....................######.....', ...Array<string>(10).fill(E), '################################', '################################'],
    [{ col: 4, row: 15 }, { col: 12, row: 15 }], [{ col: 23, row: 3 }]),
  map('fake-down', [E, E, E, E, '######..........................', '######..........................', '##########......................', ...Array<string>(7).fill(E),
    '.......................#########', '.......................#########', E, V],
  [{ col: 1, row: 3 }, { col: 3, row: 3 }], [{ col: 30, row: 13 }, { col: 27, row: 13 }]),
  // two that ask for wall jumps, or for platforms where there are none
  map('fake-cliff', [...Array<string>(7).fill(E), ...Array<string>(8).fill('................################'), ...Array<string>(3).fill('################################')],
    [{ col: 3, row: 14 }, { col: 9, row: 14 }], [{ col: 24, row: 6 }]),
  map('fake-shaft', [...Array<string>(4).fill(E), ...Array<string>(9).fill('........#####...################'), ...Array<string>(2).fill('................################'), ...Array<string>(3).fill('################################')],
    [{ col: 3, row: 14 }], [{ col: 26, row: 3 }]),
];

/** For vi.mock('../maps'): the real maps and ours. */
export function withMaps<M extends { MAPS: readonly MapDef[]; mapById(id: string): MapDef }>(real: M): M {
  return { ...real, MAPS: [...real.MAPS, ...FAKE_MAPS], mapById: (id: string) => FAKE_MAPS.find(m => m.id === id) ?? real.mapById(id) };
}
