import type { InputFrame } from '../core/types';

/** Recorded keys as short lists of numbers: which keys, for how many ticks, which keys, … */

const KEYS = ['left', 'right', 'up', 'down', 'jump', 'run'] as const;

export function pack(inputs: readonly InputFrame[]): number[] {
  const out: number[] = [];
  for (const input of inputs) {
    const keys = KEYS.reduce((n, k, i) => n + (input[k] ? 1 << i : 0), 0);
    if (out.length && out[out.length - 2] === keys) out[out.length - 1]!++;
    else out.push(keys, 1);
  }
  return out;
}

export function unpack(tape: readonly number[]): InputFrame[] {
  const out: InputFrame[] = [];
  for (let i = 0; i + 1 < tape.length; i += 2) {
    const keys = tape[i]!, frame = Object.fromEntries(KEYS.map((k, b) => [k, !!(keys & (1 << b))])) as unknown as InputFrame;
    for (let t = 0; t < tape[i + 1]!; t++) out.push(frame);
  }
  return out;
}
