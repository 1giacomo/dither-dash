import type { Level } from '../core/types';
import { sameLevel } from './edit';

const MOST = 200;

/** Undo and redo: a list of levels. A drag or a slider counts as one step. */
export class History {
  private past: Level[] = [];
  private future: Level[] = [];
  private gesture = '';
  constructor(private current: Level) {}

  get now(): Level { return this.current; }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  /** Changes with the same gesture replace each other until `settle`. */
  push(level: Level, gesture = ''): void {
    if (level === this.current) return;
    if (!gesture || gesture !== this.gesture) {
      this.past.push(this.current);
      if (this.past.length > MOST) this.past.shift();
    }
    this.gesture = gesture;
    this.future = [];
    this.current = level;
  }
  /** The mouse or key was let go. A drag that ended where it began leaves no step behind. */
  settle(): void {
    if (this.gesture && sameLevel(this.past.at(-1)!, this.current)) this.past.pop();
    this.gesture = '';
  }
  undo(): Level | null { return this.travel(this.past, this.future); }
  redo(): Level | null { return this.travel(this.future, this.past); }

  private travel(from: Level[], to: Level[]): Level | null {
    this.gesture = '';
    const level = from.pop();
    if (!level) return null;
    to.push(this.current);
    return (this.current = level);
  }
}
