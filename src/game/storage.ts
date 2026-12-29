/** Small things worth remembering between visits. Works without storage too (private windows). */
const KEY = 'dither-dash';
export interface Saved { character?: string; map?: string | null; infinite?: unknown; prizes?: Partial<Record<string, number>> }

export function load(): Saved {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch { return {}; }
}
export function save(change: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...change })); } catch { /* not remembered, that's all */ }
}
