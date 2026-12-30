import { TILE } from '../core/constants';
import type { Rng } from '../core/rng';
import type { Piece, PieceDef, World } from '../core/types';
import { makePiece, occupied, pieceDef, PIECES } from '../pieces';
import { createPlayer } from '../sim/world';
import { probe } from './probe';
import { climbs } from './walls';

/** The few kinds of pieces a level is made of. A small cast makes a level about something. */
export interface Theme {
  /** Nothing special, always there to stand on. */
  plain: PieceDef[];
  /** Things to stand on that do something. */
  special: PieceDef[];
  hazards: PieceDef[];
  gadgets: PieceDef[];
  /** Solid things tall enough to climb. Empty when the level is not about climbing. */
  tall: PieceDef[];
  /** What can carry a player through the air, for ways across that take several pieces. */
  tools: PieceDef[];
}

/** Everything the generator may put anywhere. Landmarks belong to their map, which has placed them already, and the sky is only closed for a reason. */
export const LOOSE: readonly PieceDef<any>[] = PIECES.filter(d => !d.home && !d.sky);
/** What closes the sky: see `sky.ts`. */
export const SKY: readonly PieceDef<any>[] = PIECES.filter(d => d.sky);
export const isSky = (p: Piece): boolean => !!pieceDef(p.type).sky;

interface Kind {
  inert: boolean; bounce: boolean; stands: boolean; tall: boolean;
  /** Works from afar: pulls and winds. The most fun to combine, because one flies through them. */
  reaching: boolean;
}
const kinds = new Map<string, Kind>();
/** What the default version of a piece is like. */
export function kind(def: PieceDef): Kind {
  let k = kinds.get(def.type);
  if (!k) {
    const piece = makePiece(def.type, 1, 12, 8), p = probe(piece), area = def.reach(piece);
    // as tall as it gets: straight walls all the way up?
    const rows = (def.maxSize ?? def.size).rows, high = rows < 4 ? null : probe({ ...makePiece(def.type, 1, 12, 8), rows });
    const tall = !!high?.inert && !high.hazards.length && high.rest.some(c => c.kind === 'solid' && !c.bounce && c.h >= rows * TILE);
    kinds.set(def.type, k = { tall, reaching: !!def.force && area.w * area.h > 9 * TILE * TILE, inert: p.inert && !p.hazards.length, bounce: p.bounce > 0, stands: p.spans.length > 0 });
  }
  return k;
}

/** Harmless, never changes, and holds the player up. */
export const isPlain = (d: PieceDef): boolean => d.role === 'support' && d.danger < 0.05 && !d.needsSurface && kind(d).inert && kind(d).stands
  && !probe(makePiece(d.type, 1, 12, 8)).rest.some(c => c.belt || (c.grip ?? 1) !== 1);

const carriers = new Map<string, boolean>();
/** Does it do something to a player in the air? Trampolines, wind, pulls, portals, but not honey or ice. */
export function carries(def: PieceDef): boolean {
  let yes = carriers.get(def.type);
  if (yes === undefined) {
    const piece = makePiece(def.type, 1, 12, 8), rt = { piece, def, state: def.create(piece) }, r = def.reach(piece);
    const world = { player: createPlayer({ x: 0, y: 0 }), tick: 0, time: 0, pieces: [rt], base: [], god: false } as unknown as World;
    const pushes = !!def.force && [0.2, 0.5, 0.8].some(u => [0.2, 0.5, 0.8].some(v => {
      const f = def.force!(rt, { ...createPlayer({ x: r.x + u * r.w, y: r.y + v * r.h }), vx: 90, vy: 60 }, world);
      return !!f && Math.abs(f.x) + Math.abs(f.y) > 50;
    }));
    carriers.set(def.type, yes = def.role === 'gadget' && (kind(def).bounce || pushes || (!kind(def).inert && !kind(def).stands)));
  }
  return yes;
}

/** Leads somewhere else, like a portal. Such a thing never stands around for decoration: it has to be the way on. */
export const leads = (d: PieceDef): boolean => d.role === 'gadget' && !kind(d).stands && occupied(makePiece(d.type, 1, 12, 8)).length > 1;

/** A few of them, and always one that works from afar and one that throws. */
function toolbox(rng: Rng): PieceDef[] {
  const all = rng.shuffle(LOOSE.filter(carries)), some = (list: PieceDef[]) => list.slice(0, 1);
  return [...new Set([...some(all.filter(d => kind(d).reaching)), ...some(all.filter(d => kind(d).bounce)), ...all])].slice(0, 5);
}

export function pickTheme(rng: Rng, difficulty: number): Theme {
  const some = (list: readonly PieceDef[], count: number, worst: number): PieceDef[] => {
    const fit = list.filter(d => d.danger <= worst);
    // when nothing is gentle enough, take the gentlest
    const from = fit.length ? fit : [...list].sort((a, b) => a.danger - b.danger).slice(0, 1);
    // the harder the level, the more the nasty ones get picked
    return from.map(d => ({ d, w: rng.next() + d.danger * (difficulty - 0.4) * 0.8 })).sort((a, b) => b.w - a.w).slice(0, count).map(x => x.d);
  };
  const supports = LOOSE.filter(d => d.role === 'support');
  const plain = supports.filter(isPlain), special = supports.filter(d => !isPlain(d));
  const climbing = climbs(difficulty) && rng.chance(0.3 + 0.4 * difficulty);
  return {
    tall: climbing ? supports.filter(d => kind(d).tall) : [],
    plain: rng.shuffle(plain).slice(0, 2),
    special: some(special, difficulty < 0.15 ? 1 : rng.int(1, difficulty < 0.6 ? 2 : 3), 0.2 + 0.8 * difficulty),
    hazards: some(LOOSE.filter(d => d.role === 'hazard'), difficulty < 0.15 ? 1 : difficulty < 0.6 ? 2 : 3, 0.35 + 0.65 * difficulty),
    gadgets: some(LOOSE.filter(d => d.role === 'gadget' && !leads(d)), difficulty < 0.3 ? 1 : 2, 0.25 + 0.75 * difficulty),
    tools: toolbox(rng),
  };
}
