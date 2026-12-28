/** Seeded random numbers, so the same seed always builds the same level. */
export class Rng {
  private state: number;
  constructor(seed: number) { this.state = seed >>> 0; }

  /** 0 ≤ n < 1 */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Whole number, both ends included. */
  int(min: number, max: number): number { return min + Math.floor(this.next() * (max - min + 1)); }
  range(min: number, max: number): number { return min + this.next() * (max - min); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T {
    if (!list.length) throw new Error('Rng.pick needs a list with something in it');
    return list[Math.floor(this.next() * list.length)]!;
  }
  shuffle<T>(list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }
}

/** A new seed for a new scenario. The only place that is allowed to be truly random. */
export const randomSeed = (): number => Math.floor(Math.random() * 0xffffffff);
