import { markOf, type Run, type Stage } from './stage';

/** What the story remembers between visits: one field of `Saved` in `../storage.ts`. */
export interface StorySaved {
  /** Your best run comes along. Left out: yes. */
  ghost?: boolean;
  /** Where your character stands on the board. */
  at?: string;
  /** Best runs by the id of the level. `mark`: which version of the level it was. */
  runs?: Record<string, Run & { mark: number }>;
}

/** Reads once and writes every change. Without storage it all still works until the page is closed. */
export class Progress {
  private saved: StorySaved;
  constructor(saved: StorySaved | undefined, private save: (story: StorySaved) => void) {
    this.saved = { ...saved, runs: { ...saved?.runs } };
  }

  /** Your best run on exactly this level. */
  run(stage: Stage): Run | null {
    const run = this.saved.runs![stage.id];
    return run && run.mark === markOf(stage.level) && run.ticks > 0 ? run : null;
  }
  keep(stage: Stage, run: Run): void {
    this.saved.runs = { ...this.saved.runs, [stage.id]: { ...run, mark: markOf(stage.level) } };
    this.write();
  }
  /** Only the newest of these need their ghost. Of the others the time is enough. */
  forgetKeys(but: string, prefix: string): void {
    const runs = this.saved.runs!;
    for (const id of Object.keys(runs)) if (id.startsWith(prefix) && id !== but && runs[id]!.keys) {
      const { keys, ...rest } = runs[id]!;
      void keys;
      runs[id] = rest;
    }
  }

  get ghost(): boolean { return this.saved.ghost !== false; }
  set ghost(on) { this.saved.ghost = on; this.write(); }
  get at(): string | null { return this.saved.at ?? null; }
  set at(id) { if (id === this.at) return; if (id) this.saved.at = id; else delete this.saved.at; this.write(); }

  private write(): void { this.save(this.saved); }
}
