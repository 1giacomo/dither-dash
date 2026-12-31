import type { Direction } from '../../motion/gamepad';
import { groupsOf, PARTS, type Group, type Part } from './groups';
import { nearest, type Spot } from './plan';

/** Which part one looks at, and which one of them is chosen. */
export class Choice {
  part: Part = 'people';
  /** The names of the two parts have the focus, not one of the things. */
  onTabs = false;
  private readonly at: Record<Part, string>;
  /** How many there were when one last looked. */
  private readonly seen: Record<Part, number>;

  /** `mine`: ids of whoever and whatever is there, in the order in which they came. */
  constructor(private readonly mine: (part: Part) => readonly string[]) {
    this.at = { people: mine('people')[0]!, pieces: mine('pieces')[0]! };
    this.seen = { people: mine('people').length, pieces: mine('pieces').length };
  }

  /** Opened again. Shows the newest one if something came since the last time, or else the part one saw last. Among the characters, that is whoever one plays as. */
  begin(playing: string): void {
    this.onTabs = false;
    this.at.people = playing;
    for (const part of PARTS) {
      const mine = this.mine(part);
      if (mine.length > this.seen[part]) { this.part = part; this.at[part] = mine.at(-1)!; }
      this.seen[part] = mine.length;
    }
  }

  has(id: string): boolean { return this.mine(this.part).includes(id); }
  get groups(): Group[] { return groupsOf(this.part, this.mine(this.part)); }
  /** The chosen one. When it is not in sight any more, the first one that is. */
  get id(): string {
    const { groups, part } = this;
    if (!groups.some(group => group.who.includes(this.at[part]))) this.at[part] = groups[0]!.who[0]!;
    return this.at[part];
  }
  get group(): Group { const { id } = this; return this.groups.find(group => group.who.includes(id))!; }

  pick(id: string): void { this.at[this.part] = id; this.onTabs = false; }
  show(part: Part): void { this.part = part; }
  /** An arrow key or the stick. Up from the highest floor leads to the names of the two parts. */
  go(way: Direction, spots: readonly Spot[]): void {
    if (this.onTabs) {
      if (way === 'down') this.onTabs = false;
      if (way === 'left' || way === 'right') this.show(way === 'left' ? 'people' : 'pieces');
      return;
    }
    const to = nearest(spots, this.id, way);
    if (to) this.pick(to.id); else if (way === 'up') this.onTabs = true;
  }
}
