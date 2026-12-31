import { PLAYER_H, PLAYER_W, STEP, WIDTH } from '../core/constants';
import { overlaps } from '../core/geometry';
import { capTextSize, drawCapText } from '../design/caps';
import { COLOR } from '../design/palette';
import { drawText } from '../design/text';
import { lessonOf } from '../maps/lessons';
import { capsFor } from './controls';
import type { Game } from './game';

/** Seconds in the trap until its sign comes: long enough to look for a way out first. */
export const IN_TRAP = 1.5;
/** Seconds one try may take. Good runs take 3 to 10, so by now somebody is lost. */
export const LOST = 25;

/**
 * Starting again is the one key nobody is told about before they need it. The
 * last lesson puts them where nothing else helps. Whoever didn't fall for that,
 * or never saw it, is told the first time a try goes on for too long. It is
 * said until the key has been used once, on any day.
 */
export class Stuck {
  private since = 0;
  private told = false;

  /** `known`: they have used the key before. `learned` is called when they do. `counts`: is somebody playing right now? */
  constructor(private game: Pick<Game, 'on' | 'level' | 'world' | 'status'>, private known: boolean, private o: { learned(): void; counts(): boolean; announce?(text: string): void }) {
    game.on('level', () => { this.since = 0; });
    game.on('tick', () => this.look());
  }

  private look(): void {
    const { player } = this.game.world, trap = lessonOf(this.game.level.mapId)?.trap;
    if (!trap || !this.o.counts() || !overlaps(trap, { x: player.x, y: player.y, w: PLAYER_W, h: PLAYER_H })) this.since = 0;
    else this.since += STEP;
    const tells = this.trapped || this.lost;
    if (tells && !this.told) this.o.announce?.(`Stuck? Start again with ${capsFor('restart')[0]}`);
    this.told = tells;
  }

  /** In the trap for a while. */
  get trapped(): boolean { return this.since >= IN_TRAP; }
  /** Still alive, still not there, and never told how to start again. */
  get lost(): boolean { return !this.known && !this.trapped && this.game.status === 'playing' && this.game.world.time >= LOST && this.o.counts(); }

  /** They have started again by themselves. */
  used(): void {
    this.since = 0;
    if (this.known || !this.o.counts()) return;
    this.known = true;
    this.o.learned();
  }

  /** One line at the top, in the middle, where nothing else is. */
  draw(g: CanvasRenderingContext2D): void {
    if (!this.lost) return;
    const line = `Stuck?  [${capsFor('restart')[0]}] start again`, { w, h } = capTextSize(line), x = Math.round((WIDTH - w) / 2), y = 20;
    g.fillStyle = COLOR.night;
    g.fillRect(x - 5, y - 4, w + 10, h + 8);
    drawCapText(g, line, x, y, (text, tx, ty) => drawText(g, text, tx, ty, COLOR.ink));
  }
}
