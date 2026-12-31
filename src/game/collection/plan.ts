import { textWidth } from '../../design/text';
import type { Direction } from '../../motion/gamepad';
import type { Group } from './groups';

/** Where one of them stands, in pixels of the picture. */
export interface Spot {
  /** Of a character or a piece. "@…" is a button of the screen itself. */
  id: string;
  /** Where one can click, and what the arrow keys go by. */
  x: number; y: number; w: number; h: number;
}

/** One group in its place, in pixels of the building: 0, 0 is its upper left corner. */
export interface Cell { group: Group; x: number; y: number; w: number }
export interface Plan {
  /** So many pixels of the picture for one of the building. */
  k: number;
  cells: Cell[];
  wide: number; high: number;
}
export interface Rules {
  /** Width for each member. */
  slot: number;
  /** Between two rooms, and around them. */
  wall: number;
  /** From one floor to the next. */
  floor: number;
  /** What stands on top of the building. */
  above: number;
  /** The building may be so wide, and is good to be so high: in pixels of the picture. */
  room: number; h: number;
}
/** The biggest it gets. */
const MOST = 5;

/** As big as all of it fits. Small rooms stand next to each other, the first ones on the ground floor, whoever comes later on top. */
export function plan(all: readonly Group[], { slot, wall, floor, above, room, h }: Rules): Plan {
  const need = ({ who, name }: Group): number => Math.max(who.length * slot + 6, name ? textWidth(name) + 10 : 0);
  const used = (on: readonly Group[]): number => on.reduce((sum, group) => sum + need(group) + wall, wall);
  for (let k = MOST; ; k--) {
    const most = Math.floor(room / k), floors: Group[][] = [];
    for (const group of all) {
      const last = floors.at(-1);
      if (last && used(last) + need(group) + wall <= most) last.push(group); else floors.push([group]);
    }
    const wide = Math.max(...floors.map(used)), high = floors.length * floor + wall;
    if (k > 1 && (wide > most || (high + above) * k > h)) continue;
    const cells = floors.flatMap((on, i) => {
      const extra = (wide - used(on)) / on.length;
      let x = wall;
      return on.map((group, j): Cell => {
        const cell = { group, x, y: high - (i + 1) * floor, w: j === on.length - 1 ? wide - wall - x : Math.round(need(group) + extra) };
        x += cell.w + wall;
        return cell;
      });
    });
    return { k, cells, wide, high };
  }
}
/** Where the place of member `i` begins. The one after the last is the end of the cell. */
export const edgeOf = ({ x, w, group }: Cell, i: number): number => Math.round(x + (w / group.who.length) * i);
export const middleOf = ({ x, w, group }: Cell, i: number): number => Math.round(x + (w / group.who.length) * (i + 0.5));

/** Whatever lies that way: not far, and rather straight ahead. */
export function nearest(spots: readonly Spot[], from: string, way: Direction): Spot | null {
  const now = spots.find(s => s.id === from);
  if (!now) return null;
  const flat = way === 'left' || way === 'right', back = way === 'left' || way === 'up' ? -1 : 1;
  let best: Spot | null = null, least = Infinity;
  for (const s of spots) {
    if (s === now || s.id.startsWith('@')) continue;
    const dx = s.x + s.w / 2 - now.x - now.w / 2, dy = s.y + s.h / 2 - now.y - now.h / 2;
    const ahead = (flat ? dx : dy) * back, aside = Math.abs(flat ? dy : dx);
    // left and right stay on the same floor
    if (ahead < (flat ? now.w : now.h) * 0.4 || (flat && aside > now.h * 0.4)) continue;
    const cost = ahead + aside * (flat ? 3 : 0.45);
    if (cost < least) { least = cost; best = s; }
  }
  return best;
}

/** Follows the chosen one up and down a building that is higher than the window. */
export class Camera {
  private at = NaN;
  private pushed = 0;
  /** The mouse wheel: looks further down without choosing anything. */
  push(by: number): void { this.pushed += by; }
  /** Somebody else was chosen: back to them. */
  settle(): void { this.pushed = 0; }
  /** Another building: begin where its chosen one is. */
  jump(): void { this.at = NaN; this.pushed = 0; }
  /** How far down the picture begins. `y`: the middle of the chosen one, `h`: how much is seen of `high`. */
  look(y: number, h: number, high: number, passed: number, calm: boolean): number {
    const most = Math.max(0, high - h), usual = Math.max(0, Math.min(most, y - h / 2)), to = Math.max(0, Math.min(most, usual + this.pushed));
    this.pushed = to - usual;
    this.at = calm || Number.isNaN(this.at) ? to : this.at + (to - this.at) * (1 - Math.exp(-passed * 12));
    return Math.round(this.at);
  }
}
