import type { Rarity } from '../../characters';

/** The ways to meet somebody new. */
export type Way = 'package' | 'stranger' | 'carry';
export const WAYS: readonly Way[] = ['package', 'stranger', 'carry'];

/**
 * How often, all in one place. For turning one way off, or making it rarer:
 * `ways` says how often each comes compared with the others, 0 = never.
 */
export const OFTEN = {
  ways: { package: 1, stranger: 1, carry: 1 } as Record<Way, number>,
  /** Rounds until the first one ever: early, so that one learns that it exists. */
  first: [2, 4],
  /** Rounds from one to the next, … */
  then: [6, 8],
  /** … and when nobody came along this time. */
  missed: [3, 5],
  /** How likely each of them is, compared with the others. */
  rarity: { common: 6, odd: 3, rare: 1 } as Record<Rarity, number>,
  /** How often whoever was missed last time is the one who comes. */
  again: 0.5,
};

/** What has to be remembered between visits. */
export interface Plan {
  /** Rounds until the next one. */
  wait?: number;
  /** The way it was last time. */
  way?: Way;
  /** Who got away last time. */
  missed?: string;
  /** How often each way has explained itself. */
  told?: Partial<Record<Way, number>>;
}

type Random = () => number;
const between = ([min, max]: readonly number[], random: Random): number => min! + Math.floor(random() * (max! - min! + 1));

/** One of them, by weight. Undefined when nobody has any. */
function draw<K>(weights: readonly (readonly [K, number])[], random: Random): K | undefined {
  const all = weights.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  let at = random() * all;
  for (const [key, w] of weights) if (w > 0 && (at -= w) < 0) return key;
  return undefined;
}

/** Counts the rounds and says when it is time, for which way, and who. Knows nothing about the game. */
export class Schedule {
  constructor(private plan: Plan, private keep: (plan: Plan) => void = () => {}, private random: Random = Math.random) {
    if (!(typeof plan.wait === 'number' && plan.wait >= 0)) this.change({ wait: between(OFTEN.first, random) });
  }
  get due(): boolean { return this.plan.wait! <= 0; }

  /** A round is over. */
  round(): void { if (!this.due) this.change({ wait: this.plan.wait! - 1 }); }

  /** A way that is switched on, rather not the same one as last time. */
  way(except: readonly Way[] = []): Way | undefined {
    const open = WAYS.filter(w => OFTEN.ways[w] > 0 && !except.includes(w)), others = open.filter(w => w !== this.plan.way);
    return draw((others.length ? others : open).map(w => [w, OFTEN.ways[w]] as const), this.random);
  }

  /** Who comes. `strangers`: everybody who has not joined yet. */
  who(strangers: readonly { id: string; rarity: Rarity }[]): string | undefined {
    const { missed } = this.plan;
    if (missed && strangers.some(s => s.id === missed) && this.random() < OFTEN.again) return missed;
    return draw(strangers.map(s => [s.id, OFTEN.rarity[s.rarity]] as const), this.random);
  }

  /** Is this way still so new that it should say what it is about? */
  explains(way: Way, times: number): boolean { return (this.plan.told?.[way] ?? 0) < times; }
  /** It has said so once more. */
  told(way: Way): void { this.change({ told: { ...this.plan.told, [way]: (this.plan.told?.[way] ?? 0) + 1 } }); }

  /** It is over: did they come along? */
  over(way: Way, who: string, joined: boolean): void {
    this.change({ wait: between(joined ? OFTEN.then : OFTEN.missed, this.random), way, missed: joined ? undefined : who });
  }

  private change(change: { [K in keyof Plan]: Plan[K] | undefined }): void {
    this.plan = Object.fromEntries(Object.entries({ ...this.plan, ...change }).filter(([, v]) => v !== undefined));
    this.keep(this.plan);
  }
}
