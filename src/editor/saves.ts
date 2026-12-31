import { COLS, ROWS } from '../core/constants';
import { inGrid } from '../core/geometry';
import type { Level, Piece, Rot, Tile } from '../core/types';
import { allShapes, baseAt, MAPS } from '../maps';
import { hasPiece, pieceDef } from '../pieces';
import { isRetired } from '../pieces/retired';
import { clamp, fitParam, fitSize } from './edit';

/** Reading levels from outside. Nothing in here trusts what it gets. */

export type Parsed = { level: Level; fixed: number } | { error: string };

class Bad extends Error {}
type Data = Record<string, unknown>;

const isData = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const quote = (v: unknown): string => {
  const text = v === undefined ? 'nothing' : JSON.stringify(v) ?? String(v);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};

function whole(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new Bad(`${what} should be a whole number from ${min} to ${max}, but it is ${quote(v)}.`);
  }
  return v;
}

function tile(v: unknown, what: string): Tile {
  if (!isData(v) || !Number.isInteger(v.col) || !Number.isInteger(v.row) || !inGrid(v.col as number, v.row as number)) {
    throw new Bad(`${what} needs a "col" from 0 to ${COLS - 1} and a "row" from 0 to ${ROWS - 1}, but it is ${quote(v)}.`);
  }
  return { col: v.col as number, row: v.row as number };
}

/** Levels are written down together with the size of the screen they were made for. */
const SIZE = `${COLS}x${ROWS}`;
export const writeLevel = (level: Level): string => JSON.stringify(sized(level));
const sized = (level: Level) => ({ size: SIZE, ...level });

/** A map of the game, in any of its shapes. Lessons are none. */
const mapOf = (id: unknown) => MAPS.flatMap(allShapes).find(m => m.id === id);

/** Older levels don't say their size: the ground below their start or goal has moved away since. */
function fits(data: Data, start: Tile, goal: Tile): boolean {
  if (data.size !== undefined) return data.size === SIZE;
  const map = mapOf(data.mapId)!;
  return [start, goal].every(t => '#='.includes(baseAt(map, t.col, t.row + 1)));
}

/** Ticks a saved run may take: a minute and a half. */
const MAX_RUN = 5400;

export function parseLevel(text: string): Parsed {
  if (!text.trim()) return { error: 'Paste a level first. You get one with "Copy level".' };
  let data: unknown;
  try { data = JSON.parse(text); } catch {
    return { error: 'This is not complete JSON. Copy the whole text, from the first { to the last }.' };
  }
  return readLevel(data);
}

/** Check a level from anywhere. Small things are fixed and counted, the rest is explained. */
export function readLevel(data: unknown): Parsed {
  let fixed = 0;
  const ids = new Set<number>();

  function piece(v: unknown, index: number): Piece {
    const name = `Piece ${index + 1}`;
    if (!isData(v)) throw new Bad(`${name} should be an object, but it is ${quote(v)}.`);
    if (typeof v.type !== 'string' || !hasPiece(v.type)) throw new Bad(`${name} has the type ${quote(v.type)}, which does not exist in this version.`);
    const def = pieceDef(v.type), rot = whole(v.rot ?? 0, `${name}: "rot"`, 0, 3) as Rot;
    if (!(def.rotations ?? [0]).includes(rot)) throw new Bad(`${name} (${def.name}) can't have the rotation ${rot}.`);

    // a piece may stand outside: debug mode marks it, and it can be dragged back in
    const col = whole(v.col, `${name}: "col"`, -COLS, COLS * 2), row = whole(v.row, `${name}: "row"`, -ROWS, ROWS * 2);
    const usual = rot % 2 ? { cols: def.size.rows, rows: def.size.cols } : def.size;
    const wanted = { cols: whole(v.cols ?? usual.cols, `${name}: "cols"`, 1, COLS), rows: whole(v.rows ?? usual.rows, `${name}: "rows"`, 1, ROWS) };
    const size = fitSize(def, rot, wanted);
    if (size.cols !== wanted.cols || size.rows !== wanted.rows) fixed++;

    if (v.params !== undefined && !isData(v.params)) throw new Bad(`${name}: "params" should be an object, but it is ${quote(v.params)}.`);
    const given = v.params ?? {}, params: Record<string, number> = {};
    for (const spec of def.params ?? []) {
      const n = given[spec.key];
      if (n === undefined) { params[spec.key] = spec.default; fixed++; continue; }
      if (typeof n !== 'number' || !Number.isFinite(n)) throw new Bad(`${name} (${def.name}): "${spec.key}" should be a number, but it is ${quote(n)}.`);
      params[spec.key] = fitParam(spec, n);
      if (params[spec.key] !== n) fixed++;
    }

    let id = typeof v.id === 'number' && Number.isSafeInteger(v.id) && v.id > 0 ? v.id : 0;
    if (!id || ids.has(id)) { fixed++; for (id = 1; ids.has(id);) id++; }
    ids.add(id);
    const origin = v.origin === 'generated' || v.origin === 'helper' ? v.origin : 'edited';
    // how long a power-up has been there: a note of the engine, so anything odd is left out without a word
    const rounds = typeof v.rounds === 'number' && Number.isSafeInteger(v.rounds) && v.rounds >= 0 ? { rounds: v.rounds } : {};
    return { id, type: v.type, col, row, ...size, rot, params, origin, ...rounds };
  }

  try {
    if (!isData(data)) throw new Bad(`A level is an object with "mapId", "start", "goal" and "pieces". This is ${quote(data)}.`);
    if (typeof data.mapId !== 'string' || !mapOf(data.mapId)) {
      throw new Bad(`The map ${quote(data.mapId)} does not exist in this version. Maps: ${MAPS.map(m => m.id).join(', ')}.`);
    }
    if (!Array.isArray(data.pieces)) throw new Bad(`"pieces" should be a list, but it is ${quote(data.pieces)}.`);
    if (data.pieces.length > COLS * ROWS) throw new Bad(`${data.pieces.length} pieces are too many. The level has ${COLS * ROWS} tiles.`);
    const { difficulty = 0.2 } = data;
    if (typeof difficulty !== 'number' || !Number.isFinite(difficulty)) throw new Bad(`"difficulty" should be a number from 0 to 1, but it is ${quote(difficulty)}.`);
    if (difficulty !== clamp(difficulty, 0, 1)) fixed++;
    const start = tile(data.start, '"start"'), goal = tile(data.goal, '"goal"');
    if (!fits(data, start, goal)) throw new Bad(`This level was made for another size of the screen. It has ${COLS} × ${ROWS} tiles now, and the maps were drawn anew for it.`);
    const level: Level = {
      mapId: data.mapId,
      seed: whole(data.seed ?? 0, '"seed"', 0, 0xffffffff),
      difficulty: clamp(difficulty, 0, 1),
      start, goal,
      pieces: data.pieces.filter(p => !(isData(p) && isRetired(p.type))).map(piece),
      ...engineNotes(data),
    };
    return { level, fixed };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}

/** What the engine wrote down about its level. Only a head start, so anything odd is left out without a word. */
function engineNotes(data: Record<string, unknown>): Pick<Level, 'proof' | 'teams'> {
  const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  const { proof, teams } = data, out: Pick<Level, 'proof' | 'teams'> = {};
  if (Array.isArray(proof) && proof.length % 2 === 0 && proof.every(count) && proof.reduce((n: number, v: number, i) => n + (i % 2 ? v : 0), 0) <= MAX_RUN) out.proof = proof;
  if (Array.isArray(teams) && teams.every(t => Array.isArray(t) && t.every(count))) out.teams = teams;
  return out;
}

/** "12" → 12, anything else → null. */
export function parseSeed(text: string): number | null {
  const t = text.trim(), n = Number(t);
  return /^\d{1,10}$/.test(t) && n <= 0xffffffff ? n : null;
}

// ── Named slots ───────────────────────────────────────────────────────────

const KEY = 'dither-dash.levels';
export const MOST_SLOTS = 12;
export interface Slot { name: string; level: Level }
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** What is stored, unchecked. Entries this version can't read stay untouched. */
function stored(store: Store): unknown[] {
  try {
    const data: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
const nameOf = (entry: unknown): string | null => (isData(entry) && typeof entry.name === 'string' ? entry.name : null);

/** Saved levels that can be opened. `unreadable` counts the rest. */
export function readSlots(store: Store): { slots: Slot[]; unreadable: number } {
  const all = stored(store), slots: Slot[] = [];
  for (const entry of all) {
    const name = nameOf(entry), read = readLevel((entry as Data | null)?.level);
    if (name !== null && 'level' in read) slots.push({ name, level: read.level });
  }
  return { slots, unreadable: all.length - slots.length };
}

/** Returns what went wrong, or null. Same name: the old one is replaced. */
export function saveSlot(store: Store, name: string, level: Level): string | null {
  const clean = name.trim().slice(0, 40);
  if (!clean) return 'Give the level a name first.';
  const others = stored(store).filter(e => nameOf(e) !== clean);
  if (others.length >= MOST_SLOTS) return `All ${MOST_SLOTS} places are taken. Delete a saved level first.`;
  return write(store, [{ name: clean, level: sized(level) }, ...others]);
}
export const deleteSlot = (store: Store, name: string): string | null =>
  write(store, stored(store).filter(e => nameOf(e) !== name));

function write(store: Store, entries: unknown[]): string | null {
  try { store.setItem(KEY, JSON.stringify(entries)); return null; } catch {
    return 'The browser did not let me save. Copy the level instead.';
  }
}
