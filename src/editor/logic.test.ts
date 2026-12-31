import { describe, expect, it, vi } from 'vitest';
import { COLS, ROWS, TILE } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { Collider, Level, MapDef, Piece, PieceDef } from '../core/types';

/**
 * Tested against its own small set of pieces and one map, so new or changed
 * components in the game can't break these tests.
 */
const PARTS = vi.hoisted(() => [] as PieceDef[]);
const MAP = vi.hoisted(() => ({ id: 'test', name: 'Test', starts: [], goals: [], base: [] as string[], theme: {} as MapDef['theme'], backdrop: () => {} }) as MapDef);
vi.mock('../pieces', () => {
  const pieceDef = (type: string) => { const d = PARTS.find(p => p.type === type); if (!d) throw new Error(type); return d; };
  return {
    PIECES: PARTS, pieceDef, occupied: (p: Piece) => pieceDef(p.type).occupies?.(p) ?? [pieceDef(p.type).reach(p)], hasPiece: (type: string) => PARTS.some(p => p.type === type),
    makePiece: (type: string, id: number, col: number, row: number, rot = 0) => {
      const def = pieceDef(type);
      return { id, type, col, row, rot, ...def.size, params: Object.fromEntries((def.params ?? []).map(p => [p.key, p.default])), origin: 'generated' };
    },
  };
});
vi.mock('../maps', async original => ({ ...(await original<object>()), MAPS: [MAP], mapById: () => MAP }));

const part = (type: string, kind: Collider['kind'], over: Partial<PieceDef> = {}): PieceDef => ({
  type, name: type, role: 'support', danger: 0, size: { cols: 1, rows: 1 },
  reach: pieceRect, create: () => ({}), draw: () => {},
  colliders: rt => [{ ...pieceRect(rt.piece), kind, part: 0, vx: 0, vy: 0 }], ...over,
});
PARTS.push(
  part('bar', 'solid', { size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 6, rows: 1 }, rotations: [0, 1] }),
  part('box', 'solid', { minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 } }),
  part('spike', 'hazard', {
    role: 'hazard', needsSurface: true, rotations: [0, 1, 2, 3],
    params: [{ key: 'speed', label: 'Speed', min: 10, max: 50, step: 5, default: 20 }],
  }),
  part('magnet', 'solid', { reach: p => ({ x: pieceRect(p).x - 64, y: pieceRect(p).y - 64, w: 144, h: 144 }), occupies: p => [pieceRect(p)] }),
  part('tower', 'hazard', { role: 'hazard', size: { cols: 2, rows: 3 }, reach: p => ({ x: pieceRect(p).x - 40, y: pieceRect(p).y, w: 112, h: 48 }) }),
);
MAP.base.push(
  ...Array<string>(12).fill('.'.repeat(COLS)),
  `....====${'.'.repeat(COLS - 8)}`,
  ...Array<string>(4).fill('.'.repeat(COLS)),
  `######${'~'.repeat(COLS - 12)}######`,
);

const { makePiece } = await import('../pieces');
const edit = await import('./edit');
const { concerns, describeChange, pieceProblem, problems, reachesOut, replay, sentence, standable, visibleRect } = await import('./check');
const { handleAt, handles, hit } = await import('./hit');
const { History } = await import('./history');
const { deleteSlot, MOST_SLOTS, parseLevel, parseSeed, readSlots, saveSlot, writeLevel } = await import('./saves');

const at = (type: string, id: number, col: number, row: number, over: Partial<Piece> = {}): Piece => ({ ...makePiece(type, id, col, row), ...over });
const level = (...pieces: Piece[]): Level => ({ mapId: 'test', seed: 1, difficulty: 0.5, start: { col: 1, row: 16 }, goal: { col: COLS - 2, row: 16 }, pieces });
const first = (l: Level) => l.pieces[0]!;
const px = (col: number, row: number) => ({ x: col * TILE, y: row * TILE });

describe('moving', () => {
  it('keeps a piece inside the level and marks it as edited', () => {
    const l = level(at('bar', 1, 5, 5), at('box', 2, 9, 9));
    expect(first(edit.moved(l, 1, 99, -4))).toMatchObject({ col: COLS - 3, row: 0, origin: 'edited' });
    expect(edit.moved(l, 1, 6, 5).pieces[1]).toBe(l.pieces[1]);
    expect(first(l)).toMatchObject({ col: 5, origin: 'generated' });
  });
  it('returns the same level when nothing changes', () => {
    const l = level(at('bar', 1, 5, 5));
    expect(edit.moved(l, 1, 5, 5)).toBe(l);
    expect(edit.moved(l, 7, 1, 1)).toBe(l);
    expect(edit.removed(l, 7)).toBe(l);
    expect(edit.rotated(level(at('box', 1, 5, 5)), 1, 1).pieces[0]!.origin).toBe('generated');
  });
});

describe('resizing', () => {
  it('stays between the smallest and the largest size', () => {
    const l = level(at('bar', 1, 5, 5));
    expect(first(edit.resized(l, 1, { x: 1, y: 0 }, px(30, 5)))).toMatchObject({ col: 5, cols: 6, rows: 1 });
    expect(first(edit.resized(l, 1, { x: 1, y: 0 }, px(0, 5)))).toMatchObject({ col: 5, cols: 2 });
    expect(first(edit.resized(l, 1, { x: 1, y: 1 }, px(9, 9)))).toMatchObject({ cols: 4, rows: 1 });
  });
  it('keeps the opposite edge in place', () => {
    const l = level(at('bar', 1, 5, 5));
    expect(first(edit.resized(l, 1, { x: -1, y: 0 }, px(3, 5)))).toMatchObject({ col: 3, cols: 5 });
    expect(first(edit.resized(l, 1, { x: -1, y: 0 }, px(7.4, 5)))).toMatchObject({ col: 6, cols: 2 });
    expect(first(edit.resized(l, 1, { x: -1, y: 0 }, px(-9, 5)))).toMatchObject({ col: 2, cols: 6 });
  });
  it('swaps the limits for a piece on its side', () => {
    const l = level(at('bar', 1, 5, 5, { rot: 1, cols: 1, rows: 3 }));
    expect(first(edit.resized(l, 1, { x: 1, y: 1 }, px(20, 20)))).toMatchObject({ cols: 1, rows: 6 });
    expect(first(edit.withSize(l, 1, { rows: 5 }))).toMatchObject({ cols: 1, rows: 5 });
  });
  it('moves a piece back in when it grows over the border', () => {
    expect(first(edit.withSize(level(at('bar', 1, COLS - 3, 5)), 1, { cols: 6 }))).toMatchObject({ col: COLS - 6, cols: 6 });
  });
  it('has handles only where the size can change', () => {
    expect(handles(at('bar', 1, 5, 5)).map(h => h.side)).toEqual([{ x: -1, y: 0 }, { x: 1, y: 0 }]);
    expect(handles(at('box', 1, 5, 5))).toHaveLength(8);
    expect(handles(at('tower', 1, 5, 5))).toHaveLength(0);
    expect(handleAt(at('bar', 1, 5, 5), { x: 8 * TILE + 2, y: 5.5 * TILE })?.side).toEqual({ x: 1, y: 0 });
    expect(handleAt(at('bar', 1, 5, 5), px(6.5, 5.5))).toBeNull();
  });
});

describe('rotating', () => {
  it('goes through the allowed rotations both ways', () => {
    let l = level(at('spike', 1, 5, 5));
    const seen = [1, 2, 3, 4].map(() => first(l = edit.rotated(l, 1, 1)).rot);
    expect(seen).toEqual([1, 2, 3, 0]);
    expect(first(edit.rotated(l, 1, -1)).rot).toBe(3);
  });
  it('turns around the middle and comes back', () => {
    const l = level(at('bar', 1, 5, 5)), side = edit.rotated(l, 1, 1);
    expect(first(side)).toMatchObject({ col: 6, row: 4, cols: 1, rows: 3, rot: 1 });
    expect(first(edit.rotated(side, 1, 1))).toMatchObject({ col: 5, row: 5, cols: 3, rows: 1, rot: 0 });
  });
});

describe('adding, copying and swapping', () => {
  it('puts a new piece under the mouse, inside the level, with its own id', () => {
    const { level: l, id } = edit.placed(level(at('box', 4, 1, 1)), 'bar', px(10.5, 5.5));
    expect(id).toBe(5);
    expect(l.pieces[1]).toMatchObject({ id: 5, col: 9, row: 5, cols: 3, origin: 'edited' });
    expect(edit.placed(l, 'tower', px(99, 99)).level.pieces[2]).toMatchObject({ col: COLS - 2, row: ROWS - 3 });
  });
  it('puts a copy in a free place', () => {
    const l = level(at('box', 1, 5, 5), at('box', 2, 6, 5)), copy = edit.duplicated(l, 1)!;
    expect(copy.id).toBe(3);
    const p = copy.level.pieces[2]!;
    expect([[p.col, p.row]]).not.toContainEqual([6, 5]);
    expect(Math.hypot(p.col - 6, p.row - 5)).toBe(1);
    expect(p.params).not.toBe(l.pieces[0]!.params);
    expect(edit.duplicated(l, 9)).toBeNull();
  });
  it('finds the closest free spot off the ground', () => {
    expect(edit.freeSpot(level(), at('box', 1, 0, 0), { col: 2, row: 17 })).toEqual({ col: 2, row: 16 });
  });
  it('puts a copy where the moving parts have room too', () => {
    const { level: l } = edit.duplicated(level(at('tower', 1, 10, 5)), 1)!;
    expect(problems(l)).toEqual([]);
  });
  it('swaps for another kind on the same surface', () => {
    const l = level(at('spike', 1, 8, 11));
    expect(first(edit.swapped(l, 1, 'tower'))).toMatchObject({ type: 'tower', col: 8, row: 9, cols: 2, rows: 3, params: {} });
    expect(first(edit.swapped(edit.swapped(l, 1, 'tower'), 1, 'spike'))).toMatchObject({ row: 11, params: { speed: 20 } });
  });
  it('keeps a number inside its range', () => {
    const l = level(at('spike', 1, 5, 5));
    expect(first(edit.withParam(l, 1, 'speed', 900)).params).toEqual({ speed: 50 });
    expect(edit.withParam(l, 1, 'speed', NaN)).toBe(l);
    expect(edit.withParam(l, 1, 'colour', 3)).toBe(l);
  });
});

describe('what is under the mouse', () => {
  const l = level(at('box', 1, 5, 5, { cols: 3, rows: 3 }), at('box', 2, 6, 6));
  it('is the top piece, unless another one is selected', () => {
    expect(hit(l, px(6.5, 6.5))).toBe(2);
    expect(hit(l, px(6.5, 6.5), 1)).toBe(1);
    expect(hit(l, px(20, 3))).toBeNull();
  });
  it('can be the start or the goal', () => {
    expect(hit(l, px(1.5, 16.5))).toBe('start');
    expect(hit(l, px(COLS - 1.5, 15.5))).toBe('goal');
  });
});

describe('problems', () => {
  it('finds pieces outside, in the ground and in the void', () => {
    const l = level();
    expect(pieceProblem(l, at('box', 1, COLS, 5))?.short).toBe('Outside');
    expect(pieceProblem(l, at('bar', 1, 5, 12))?.short).toBe('In the ground');
    expect(pieceProblem(l, at('box', 1, 9, 17))?.short).toBe('In the void');
    expect([reachesOut(at('tower', 1, 1, 5)), reachesOut(at('tower', 1, 9, 5))]).toEqual([true, false]);
    expect(pieceProblem(l, at('tower', 1, 9, 5))).toBeNull();
    expect(visibleRect(at('box', 1, COLS, 5))).toEqual({ x: (COLS - 1) * TILE, y: 5 * TILE, w: TILE, h: TILE });
  });
  it('lets the start and the goal stand on ground and on pieces only', () => {
    const l = level(at('bar', 1, 10, 8), at('spike', 2, 20, 8)), spots = standable(l, 'start');
    const has = (col: number, row: number) => spots.some(t => t.col === col && t.row === row);
    expect([has(2, 16), has(5, 11), has(11, 7)]).toEqual([true, true, true]);
    expect([has(2, 10), has(20, 7), has(11, 8), has(30, 16), has(9, 16)]).toEqual([false, false, false, false, false]);
    expect(problems(l)).toEqual([]);
    expect(problems({ ...l, start: { col: 15, row: 3 } })).toMatchObject([{ at: 'start', short: 'No ground' }]);
  });
  it('finds pieces in each other’s way, moving parts included, and the part they share', () => {
    expect(problems(level(at('box', 1, 5, 5), at('box', 2, 6, 5)))).toEqual([]);
    // the tower reaches 40 px to the left of its own tiles
    const l = level(at('box', 1, 18, 5), at('tower', 2, 20, 5), at('box', 3, 2, 2)), found = problems(l);
    expect(found).toMatchObject([{ at: 2, other: 1, short: 'Overlap', shared: { x: 18 * TILE, y: 5 * TILE, w: TILE, h: TILE } }]);
    expect([1, 2, 3].map(id => concerns(found[0]!, id))).toEqual([true, true, false]);
    expect(sentence(l, found[0]!)).toBe('tower and box are in each other’s way');
    expect(sentence(l, found[0]!, 1, 'This piece')).toBe('This piece and tower are in each other’s way');
  });
  it('asks a piece what it takes, when that is not everything it reaches', () => {
    const l = level(at('box', 1, 11, 5), at('magnet', 2, 10, 5));
    expect(problems(l)).toEqual([]);
    expect(problems(level(at('box', 1, 10, 5), at('magnet', 2, 10, 5)))).toMatchObject([{ at: 2, other: 1 }]);
  });
  it('moves the start to the next spot in a direction', () => {
    const spots = standable(level(), 'start');
    expect(edit.nextSpot(spots, { col: 1, row: 16 }, 1, 0)).toEqual({ col: 2, row: 16 });
    expect(edit.nextSpot(spots, { col: 5, row: 16 }, 0, -1)).toEqual({ col: 5, row: 11 });
    expect(edit.nextSpot(spots, { col: 0, row: 16 }, -1, 0)).toBeUndefined();
    expect(edit.nearest(spots, px(5.5, 13))).toEqual({ col: 5, row: 11 });
  });
  it('replays inputs until the run is over', () => {
    const idle = { left: false, right: true, up: false, down: false, jump: false, run: true };
    const run = replay(level(), Array(900).fill(idle));
    expect(run.length).toBeLessThan(900);
    expect(run.at(-1)!.dead).toBe(true);
  });
  it('describes what is different', () => {
    const l = level(at('box', 1, 5, 5), at('box', 2, 9, 9));
    expect(describeChange(l, structuredClone(l))).toBe('');
    expect(describeChange(l, edit.moved(l, 1, 6, 6))).toBe('1 piece changed');
    expect(describeChange(l, edit.removed(l, 1))).toBe('1 pieces instead of 2');
  });
});

describe('undo', () => {
  const [a, b, c, d] = [0, 1, 2, 3].map(n => level(at('box', 1, n, 5))) as [Level, Level, Level, Level];
  it('walks back and forth', () => {
    const h = new History(a);
    h.push(b); h.push(c);
    expect(h.undo()).toBe(b);
    expect(h.undo()).toBe(a);
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBe(b);
    h.push(d);
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe(b);
  });
  it('counts a drag as one step, and none when it ends where it began', () => {
    const h = new History(a);
    h.push(b, 'drag'); h.push(c, 'drag'); h.settle();
    h.push(d, 'drag'); h.settle();
    expect(h.undo()).toBe(c);
    expect(h.undo()).toBe(a);
    h.push(b, 'drag'); h.push(level(at('box', 1, 0, 5, { origin: 'edited' })), 'drag'); h.settle();
    expect(h.canUndo).toBe(false);
  });
});

describe('loading', () => {
  const error = (over: object) => { const r = parseLevel(JSON.stringify({ ...level(), ...over })); return 'error' in r ? r.error : ''; };
  it('gives back exactly what was copied', () => {
    const l = level(at('bar', 1, 5, 5, { rot: 1, cols: 1, rows: 4 }), at('spike', 7, 40, 5, { origin: 'helper' }));
    expect(parseLevel(JSON.stringify(l))).toEqual({ level: l, fixed: 0 });
  });
  it('keep what the engine wrote down, unless it makes no sense', () => {
    const old = level(at('box', 1, 5, 5, { rounds: 3 }));
    expect(parseLevel(JSON.stringify(old))).toEqual({ level: old, fixed: 0 });
    const noted = { ...level(), proof: [34, 60, 50, 12], teams: [[1, 2]] };
    expect(parseLevel(JSON.stringify(noted))).toEqual({ level: noted, fixed: 0 });
    for (const proof of ['x', [1], [1, -4], [1, 1e9], [1, null]]) expect(parseLevel(JSON.stringify({ ...level(), proof, teams: [3] }))).toEqual({ level: level(), fixed: 0 });
  });
  it('knows levels from before the screen grew, and says so', () => {
    expect(error({ goal: { col: 30, row: 16 } })).toContain('another size of the screen'); // its ground has moved away
    expect(error({ size: '32x18' })).toContain('another size of the screen');
    // a new one may start and end in the air, as long as it says that it is a new one
    const l = { ...level(), goal: { col: 30, row: 4 } };
    expect(parseLevel(writeLevel(l))).toEqual({ level: l, fixed: 0 });
  });
  it('says what is wrong', () => {
    expect(parseLevel('')).toHaveProperty('error');
    expect(parseLevel('{"mapId": ')).toHaveProperty('error', expect.stringContaining('not complete JSON'));
    for (const text of ['null', '3', '[]', '"level"', '{}']) expect(parseLevel(text)).toHaveProperty('error');
    expect(error({ mapId: 'moon' })).toContain('"moon"');
    expect(error({ pieces: {} })).toContain('list');
    expect(error({ start: { col: 1.5, row: 2 } })).toContain('"start"');
    expect(error({ goal: null })).toContain('"goal"');
    expect(error({ seed: -1 })).toContain('"seed"');
    expect(error({ difficulty: 'hard' })).toContain('"difficulty"');
    expect(error({ pieces: [null] })).toContain('Piece 1');
    expect(error({ pieces: [at('box', 1, 1, 1), { type: 'ghost' }] })).toContain('Piece 2 has the type "ghost"');
    expect(error({ pieces: [at('box', 1, 1, 1, { rot: 2 })] })).toContain('rotation 2');
    expect(error({ pieces: [{ ...at('spike', 1, 1, 1), params: { speed: 'fast' } }] })).toContain('"speed"');
    expect(error({ pieces: [{ ...at('box', 1, 1, 1), col: null }] })).toContain('"col"');
    expect(error({ pieces: Array(9999).fill(at('box', 1, 1, 1)) })).toContain('too many');
  });
  it('fixes small things and counts them', () => {
    const r = parseLevel(JSON.stringify(level(
      at('spike', 1, 5, 5, { params: { speed: 1e9 } }), at('box', 1, 5, 5, { cols: 30 }), at('spike', 3, 5, 5, { params: {} }))));
    expect(r).toMatchObject({ fixed: 4, level: { pieces: [{ params: { speed: 50 } }, { id: 2, cols: 4 }, { params: { speed: 20 } }] } });
  });
  it('leaves out what is no longer in the game', () => {
    const l = level(at('box', 1, 5, 5)), save = { id: 2, type: 'power.save', col: 3, row: 3, cols: 1, rows: 1, rot: 0, params: {}, origin: 'edited' };
    expect(parseLevel(JSON.stringify({ ...l, pieces: [save, ...l.pieces] }))).toEqual({ level: l, fixed: 0 });
  });
  it('reads seeds', () => {
    expect(parseSeed(' 42 ')).toBe(42);
    for (const text of ['', '-1', '1.5', 'abc', '99999999999', '4294967296', '1e3']) expect(parseSeed(text)).toBeNull();
  });
});

describe('saved levels', () => {
  const store = (text: string | null = null) => ({ text, getItem() { return this.text; }, setItem(_: string, v: string) { this.text = v; } });
  it('can be saved, replaced and deleted', () => {
    const s = store(), l = level(at('box', 1, 5, 5));
    expect(saveSlot(s, '  ', l)).toBe('Give the level a name first.');
    expect(saveSlot(s, ' One ', l)).toBeNull();
    saveSlot(s, 'Two', l);
    saveSlot(s, 'One', level());
    expect(readSlots(s).slots.map(x => [x.name, x.level.pieces.length])).toEqual([['One', 0], ['Two', 1]]);
    deleteSlot(s, 'One');
    expect(readSlots(s).slots.map(x => x.name)).toEqual(['Two']);
    for (let i = 0; i < MOST_SLOTS - 1; i++) expect(saveSlot(s, `n${i}`, l)).toBeNull();
    expect(saveSlot(s, 'one more', l)).toContain('taken');
  });
  it('survives bad data and keeps what it cannot read', () => {
    for (const text of ['{', '3', 'null', '[null, 3, {"name": 4}]']) expect(readSlots(store(text)).slots).toEqual([]);
    const s = store(JSON.stringify([{ name: 'Newer', level: { mapId: 'later' } }]));
    expect(readSlots(s)).toEqual({ slots: [], unreadable: 1 });
    saveSlot(s, 'Mine', level());
    expect(s.text).toContain('Newer');
    const old = store(JSON.stringify([{ name: 'Old', level: { ...level(), goal: { col: 30, row: 16 } } }]));
    expect(readSlots(old)).toEqual({ slots: [], unreadable: 1 });
  });
  it('explains when the browser refuses', () => {
    expect(saveSlot({ getItem: () => null, setItem() { throw new Error('full'); } }, 'x', level())).toContain('did not let me save');
  });
});
