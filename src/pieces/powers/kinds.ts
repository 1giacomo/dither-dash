import type { ParamSpec } from '../../core/types';

/**
 * Every power-up by number, because the player's state is made of numbers.
 * One rule for all that need a key: jump, pressed in mid-air, uses it. The
 * jetpack starts by itself when the jump before it is still held.
 */
export const JETPACK = 1, GLIDER = 2, AIR_JUMP = 3, DASH = 4, BLINK = 5, STAR = 6, SHIELD = 7, SAVE = 8, FREEZE = 9, SLOW = 10;

export interface PowerKind {
  id: number;
  /** Its piece is "power.<key>". */
  key: string;
  name: string;
  /** How to use it, shown when it is picked up. Empty: works by itself. */
  how: string;
  /**
   * time: runs out by itself. fuel: runs out while in use. uses: a number of times.
   * once: stays until it is needed.
   */
  lasts: 'time' | 'fuel' | 'uses' | 'once';
  /** How much of it there is. */
  amount?: ParamSpec;
}

const seconds = (label: string, min: number, max: number, usual: number): ParamSpec =>
  ({ key: 'amount', label, min, max, step: 0.1, default: usual, unit: 's' });
const times = (label: string, max: number, usual: number): ParamSpec =>
  ({ key: 'amount', label, min: 1, max, step: 1, default: usual });

export const POWERS: readonly PowerKind[] = [
  { id: JETPACK, key: 'jetpack', name: 'Jetpack', how: 'Keep holding jump', lasts: 'fuel', amount: seconds('Fuel', 0.4, 4, 1.6) },
  { id: GLIDER, key: 'glider', name: 'Glider', how: 'Hold jump in the air', lasts: 'fuel', amount: seconds('Gliding time', 0.4, 5, 1.5) },
  { id: AIR_JUMP, key: 'airjump', name: 'Double jump', how: 'Jump in the air', lasts: 'uses', amount: times('Extra jumps', 5, 2) },
  { id: DASH, key: 'dash', name: 'Dash', how: 'Jump in the air', lasts: 'uses', amount: times('Dashes', 5, 3) },
  { id: BLINK, key: 'blink', name: 'Blink', how: 'Jump in the air', lasts: 'uses', amount: times('Blinks', 5, 2) },
  { id: STAR, key: 'star', name: 'Invincible', how: '', lasts: 'time', amount: seconds('Time', 0.5, 5, 1) },
  { id: SHIELD, key: 'shield', name: 'Shield', how: '', lasts: 'once', amount: times('Hits it takes', 3, 1) },
  { id: SAVE, key: 'save', name: 'Save point', how: '', lasts: 'once' },
  { id: FREEZE, key: 'freeze', name: 'Freeze', how: '', lasts: 'time', amount: seconds('Time', 0.5, 8, 3) },
  { id: SLOW, key: 'slow', name: 'Slow motion', how: '', lasts: 'time', amount: seconds('Time', 0.5, 8, 4) },
];

const byId = new Map(POWERS.map(k => [k.id, k]));
export const powerKind = (id: number): PowerKind | undefined => byId.get(id);
