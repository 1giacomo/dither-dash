import type { Rarity } from '../../characters';

/** How often somebody new turns up, all in one place. */
export const OFTEN = {
  /** Rounds until the first one ever: early, so that one learns that it exists. */
  first: [2, 4],
  /** Rounds from one to the next, … */
  then: [6, 8],
  /** … and when nobody came along this time. */
  missed: [3, 5],
  /**
   * Whoever is due waits until the map has become interesting: how likely they
   * come in its first round, in its second and so on. After these for certain.
   * The rounds they waited are taken off the next wait, so this only moves them
   * to later in a map. It doesn't make them any rarer.
   */
  chances: [0.05, 0.15, 0.35, 0.6, 0.8],
  /** Rounds without anybody in between, at least. */
  pause: 2,
  /** For somebody who never sees more than the first rounds of a map: nobody waits longer than this. */
  patience: 8,
  /** How likely each of them is, compared with the others. */
  rarity: { common: 6, odd: 3, rare: 1 } as Record<Rarity, number>,
  /** How often whoever was missed last time is the one who comes. */
  again: 0.5,
};

/** What has to be remembered between visits. */
export interface Plan {
  /** Rounds until the next one is due. */
  wait?: number;
  /** Rounds somebody has been due without coming. */
  late?: number;
  /** Who got away last time. */
  missed?: string;
  /** How often it has explained itself. By name, since there used to be more ways than this one. */
  told?: { carry?: number };
}

type Random = () => number;
const between = ([min, max]: readonly number[], random: Random): number => min! + Math.floor(random() * (max! - min! + 1));
const count = (v: unknown): number | undefined => (typeof v === 'number' && v >= 0 ? v : undefined);

/** One of them, by weight. Undefined when nobody has any. */
export function byWeight<K>(weights: readonly (readonly [K, number])[], random: Random): K | undefined {
  const all = weights.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  let at = random() * all;
  for (const [key, w] of weights) if (w > 0 && (at -= w) < 0) return key;
  return undefined;
}

/** Counts the rounds and says when it is time, and for whom. Knows nothing about the game. */
export class Schedule {
  private plan: Required<Pick<Plan, 'wait' | 'late'>> & Plan;

  /** `plan`: what was remembered. Anything can be in there. */
  constructor({ wait, late, missed, told }: Plan, private keep: (plan: Plan) => void = () => {}, private random: Random = Math.random) {
    this.plan = { wait: count(wait) ?? between(OFTEN.first, random), late: count(late) ?? 0, missed, told };
    if (count(wait) === undefined) this.change({});
  }
  get due(): boolean { return this.plan.wait <= 0; }

  /** A round without anybody is over. */
  round(): void { this.change(this.due ? { late: this.plan.late + 1 } : { wait: this.plan.wait - 1 }); }

  /** Does somebody come now? To be asked once for each round. `round`: how many there have been on this map, this one included. */
  comes(round: number): boolean {
    return this.due && (this.plan.late >= OFTEN.patience || this.random() < (OFTEN.chances[round - 1] ?? 1));
  }

  /** Who comes. `strangers`: everybody who has not joined yet. */
  who(strangers: readonly { id: string; rarity: Rarity }[]): string | undefined {
    const { missed } = this.plan;
    if (missed && strangers.some(s => s.id === missed) && this.random() < OFTEN.again) return missed;
    return byWeight(strangers.map(s => [s.id, OFTEN.rarity[s.rarity]] as const), this.random);
  }

  /** Is it still so new that it should say what it is about? */
  explains(times: number): boolean { return (this.plan.told?.carry ?? 0) < times; }
  /** It has said so once more. */
  told(): void { this.change({ told: { carry: (this.plan.told?.carry ?? 0) + 1 } }); }

  /** It is over: did they come along? */
  over(who: string, joined: boolean): void {
    const wait = between(joined ? OFTEN.then : OFTEN.missed, this.random) - this.plan.late;
    this.change({ wait: Math.max(OFTEN.pause, wait), late: 0, missed: joined ? undefined : who });
  }

  private change(change: Partial<typeof this.plan>): void {
    this.plan = { ...this.plan, ...change };
    this.keep(Object.fromEntries(Object.entries(this.plan).filter(([, v]) => v !== undefined)));
  }
}
