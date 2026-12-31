import type { PadKind, PadPart } from '../design/caps';
import { padKind } from '../motion/gamepad';

/** Which keys and buttons do what. Every place that shows controls reads them from here. */
export interface Control {
  does: string;
  /** Names of caps, see src/design/caps.ts. */
  keys: readonly string[];
  /** Places on a gamepad. Empty: only the keyboard has it. */
  pad: readonly PadPart[];
}

export const CONTROLS = {
  move: { does: 'Move', keys: ['WASD', 'Arrows'], pad: ['stick'] },
  jump: { does: 'Jump, hold for higher', keys: ['Space'], pad: ['bottom'] },
  run: { does: 'Rush', keys: ['Shift'], pad: ['r2', 'left'] },
  drop: { does: 'Drop through thin platforms', keys: ['S', '↓'], pad: ['stick down'] },
  restart: { does: 'Start again', keys: ['R'], pad: ['top'] },
  shuffle: { does: 'Shuffle the pieces, hold for another map', keys: ['N'], pad: ['east'] },
  help: { does: 'Take the help that is offered, hold for no', keys: ['H'], pad: ['west'] },
  answer: { does: 'Play as somebody who has just joined', keys: ['Enter'], pad: ['west'] },
  practice: { does: 'Practice flag, on and off', keys: ['C'], pad: [] },
  dance: { does: 'Dance', keys: ['F'], pad: ['right stick up'] },
  gesture: { does: 'Small gestures', keys: ['G'], pad: ['right stick'] },
  build: { does: 'Change the level, and go on', keys: ['Tab'], pad: ['up'] },
  character: { does: 'Change character, in this menu', keys: ['Q', 'E'], pad: ['l2', 'r2'] },
  menu: { does: 'This menu', keys: ['Esc'], pad: ['start'] },
} as const satisfies Record<string, Control>;
export type ControlName = keyof typeof CONTROLS;

/** What the player is using right now: the name of the gamepad, null = the keyboard. */
export const inHand: { pad: string | null } = { pad: null };

/** The cap for a place on this gamepad. */
export const padCap = (part: PadPart, id: string): `${PadKind} ${PadPart}` => `${padKind(id)} ${part}`;

/** The caps to show for something, for what is in hand. Empty if the gamepad can't do it. */
export function capsFor(name: ControlName, pad = inHand.pad): string[] {
  const control: Control = CONTROLS[name];
  return pad === null ? [...control.keys] : control.pad.map(part => padCap(part, pad));
}

/** How to use a power-up, with a picture instead of the word: 'Hold jump in the air' → 'Hold [Space] in the air'. */
export const withJumpCap = (how: string, pad = inHand.pad): string => how.replace(/\bjump\b/i, `[${capsFor('jump', pad)[0]}]`);
