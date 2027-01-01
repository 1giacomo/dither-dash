import { PLAYER_H, PLAYER_W, STEP, TILE } from '../core/constants';
import { standIn } from '../core/geometry';
import type { Level } from '../core/types';
import { lessonOf } from '../maps/lessons';
import type { Game } from './game';

/** Seconds of trying without getting anywhere new. Standing around counts half. */
export const LOST = 8;
/** How far from the start, or the flag, that has to be. Closer to it, starting again changes nothing. */
export const AWAY = 6 * TILE;
/** Two places closer together than this are the same one. */
const PLACE = 2 * TILE;

/**
 * Notices when somebody is alive but gets nowhere: in a pit without a way out, or
 * below a platform that is gone. Then it is time to mention the key for starting
 * again (see hints.ts), and as soon as they get somewhere new, it isn't any more.
 */
export class Stuck {
  /** Where they have been in this try. */
  private readonly seen = new Set<string>();
  private since = 0;
  private level: Level | null = null;
  private clock = 0;

  /** `counts`: is somebody playing right now? */
  constructor(private game: Pick<Game, 'on' | 'level' | 'world' | 'status' | 'from' | 'practising'>, private counts: () => boolean) {
    game.on('tick', () => this.look());
  }

  private look(): void {
    const { level, world: { player: p, time } } = this.game;
    // another try, or a level that looks different now
    if (level !== this.level || time < this.clock) { this.seen.clear(); this.since = 0; this.level = level; }
    this.clock = time;
    if (!this.counts()) return;
    const place = `${Math.floor((p.x + PLAYER_W / 2) / PLACE)},${Math.floor((p.y + PLAYER_H / 2) / PLACE)}`;
    if (!this.seen.has(place)) { this.seen.add(place); this.since = 0; } else this.since += p.grounded && !p.vx ? STEP / 2 : STEP;
  }

  /** In a lesson the signs say what to do, and that is never to start again. */
  get now(): boolean {
    const { level, status, from, practising, world: { player } } = this.game, start = practising && from ? from.player : standIn(level.start);
    return this.since >= LOST && status === 'playing' && Math.hypot(player.x - start.x, player.y - start.y) >= AWAY && this.counts() && !lessonOf(level.mapId);
  }
}
