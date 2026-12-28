/** Watches how the player does and decides how hard the next scenario should be. */
export interface Advice {
  difficulty: number;
  /** harder: add to this scenario. easier: help with it. keep: same scenario again. */
  next: 'harder' | 'easier' | 'keep';
}

export class Director {
  constructor(public difficulty = 0.2) {}
  private deaths = 0;

  won(_seconds: number): Advice {
    this.deaths = 0;
    this.difficulty = Math.min(1, this.difficulty + 0.08);
    return { difficulty: this.difficulty, next: 'harder' };
  }
  died(): Advice {
    this.deaths++;
    if (this.deaths % 4) return { difficulty: this.difficulty, next: 'keep' };
    this.difficulty = Math.max(0, this.difficulty - 0.08);
    return { difficulty: this.difficulty, next: 'easier' };
  }
}
