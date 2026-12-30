import { HEIGHT, STEP } from '../core/constants';
import { goalRect, overlaps, playerRect, standIn, touches } from '../core/geometry';
import type { Collider, InputFrame, Level, PlayerState, SimEvent, Vec, World } from '../core/types';
import { mapById, mapColliders } from '../maps';
import { stepPlayer } from '../motion/step-player';
import { pieceDef } from '../pieces';
import { ignite, isFrozen, pickUps, takeHit, usePower } from '../pieces/powers/act';
import { standStill } from '../pieces/powers/ice';
import { isRetired } from '../pieces/retired';

export function createPlayer(at: Vec): PlayerState {
  return {
    x: at.x, y: at.y, vx: 0, vy: 0, facing: 1,
    grounded: false, groundPiece: -1, groundPart: 0,
    coyote: 0, buffer: 0, jumpHeld: false, jumping: false, running: false,
    wall: 0, sliding: false, landed: 1000,
    wallCoyote: 0, kick: 0, leap: 0, leapTime: 0, stale: 0, cling: 0, liftX: 0, liftY: 0, lift: 0, boost: 0, bump: 0, bumpTime: 0,
    power: 0, powerLeft: 0, powerFull: 0, powerOn: false, dash: 0, safe: 0,
    dead: false, finished: false,
  };
}

export function createWorld(level: Level): World {
  return {
    level, time: 0, tick: 0, god: false,
    player: createPlayer(standIn(level.start)),
    pieces: level.pieces.filter(p => !isRetired(p.type)).map(piece => {
      const def = pieceDef(piece.type);
      return { piece, def, state: def.create(piece) };
    }),
    base: mapColliders(mapById(level.mapId)),
  };
}

/** An independent copy that can run ahead without touching the original. */
export function cloneWorld(w: World): World {
  return {
    ...w,
    player: { ...w.player },
    pieces: w.pieces.map(rt => ({ piece: rt.piece, def: rt.def, state: { ...rt.state } })),
  };
}

/** Every collider right now, and which piece each one belongs to (0 = the base, so its hazards are the void). */
export function worldColliders(w: World): { colliders: Collider[]; owners: number[] } {
  const colliders: Collider[] = [...w.base];
  const owners: number[] = new Array(w.base.length).fill(0), frozen = isFrozen(w.player), body = playerRect(w.player);
  for (const rt of w.pieces) for (const c of rt.def.colliders(rt)) {
    // what is frozen hurts nobody, and one can stand on all of it
    const now = frozen ? standStill(c, body) : c;
    if (!now) continue;
    colliders.push(now);
    owners.push(rt.piece.id);
  }
  return { colliders, owners };
}

/** Move the clock and the pieces only. The player stays where it is. `who`: whose power-up counts, if not theirs. */
export function stepPieces(w: World, who: Readonly<PlayerState> = w.player): void {
  if (isFrozen(who)) w.tick++; else movePieces(w);
}
/** The same without looking at the player, who may have frozen them. */
export function movePieces(w: World): void {
  w.time += STEP;
  w.tick++;
  for (const rt of w.pieces) rt.def.step?.(rt, STEP, w);
}

/** Advance everything by one tick. Same world + same inputs = same result, always. */
export function stepWorld(w: World, input: InputFrame): SimEvent[] {
  const p = w.player;
  stepPieces(w);
  if (p.dead || p.finished) return [];

  const { colliders, owners } = worldColliders(w);
  const force = { x: 0, y: 0 };
  if (!isFrozen(p)) for (const rt of w.pieces) {
    const f = rt.def.force?.(rt, p, w);
    if (f) { force.x += f.x; force.y += f.y; }
  }

  if (p.safe) p.safe = p.safe > STEP + 1e-6 ? p.safe - STEP : 0;
  const used = p.power ? usePower(w, input, colliders, force) : null;
  const { contacts, events } = stepPlayer(p, input, colliders, owners, force, STEP);
  if (p.power) ignite(p, events);
  if (used?.length) events.unshift(...used);
  for (const contact of contacts) {
    if (!contact.piece) continue;
    const rt = w.pieces.find(r => r.piece.id === contact.piece);
    rt?.def.onContact?.(rt, contact, w);
  }

  if (!p.dead) pickUps(w, events);
  const box = playerRect(p);
  const at = { x: p.x, y: p.y };
  if (p.dead) return events; // crushed while moving
  if (p.y > HEIGHT + 24) {
    p.dead = true;
    events.push({ type: 'die', cause: 'void', ...at });
  } else if (!w.god && colliders.some((c, i) => c.kind === 'hazard' && !(owners[i] && isFrozen(p)) && touches(box, c))) { // it may have been picked up just now
    const isVoid = colliders.some((c, i) => c.kind === 'hazard' && !owners[i] && touches(box, c));
    if (isVoid || !takeHit(p, events)) {
      p.dead = true;
      events.push({ type: 'die', cause: isVoid ? 'void' : 'hazard', ...at });
    }
  }
  if (p.dead) return events;
  if (overlaps(box, goalRect(w.level.goal))) {
    p.finished = true;
    events.push({ type: 'finish', ...at });
  }
  return events;
}
