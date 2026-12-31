import type { PadKind, PadPart } from '../design/caps';
import { labels, padKind } from '../motion/gamepad';

/** The two things one does: play the level, or change it. */
export type Mode = 'run' | 'build';
/** A place on a gamepad, or yes and back, which are not at the same place on all of them. */
export type PadPlace = PadPart | 'ok' | 'back';

/** Which keys and buttons do what. Every place that shows controls reads them from here. */
export interface Control {
  /** One or two words. */
  does: string;
  /** What else it does, smaller below that. */
  more?: string;
  /** Names of caps, see src/design/caps.ts. */
  keys: readonly string[];
  /** Places on a gamepad. Empty: only the keyboard has it. */
  pad: readonly PadPlace[];
  /** Where the menu shows it. Without one it is an easter egg, or shows itself where it is needed. */
  mode?: Mode;
}

export const CONTROLS = {
  move: { does: 'Move', keys: ['WASD', 'Arrows'], pad: ['stick'], mode: 'run' },
  jump: { does: 'Jump', keys: ['Space'], pad: ['bottom'], mode: 'run' },
  run: { does: 'Rush', keys: ['Shift'], pad: ['r2'], mode: 'run' },
  restart: { does: 'Restart', keys: ['R'], pad: ['top'], mode: 'run' },
  build: { does: 'Build', keys: ['Tab'], pad: ['up'], mode: 'run' },
  help: { does: 'Help', more: 'hold: no', keys: ['H'], pad: ['west'], mode: 'run' },
  shuffle: { does: 'Shuffle', more: 'hold: skip map', keys: ['N'], pad: ['east'], mode: 'run' },
  practice: { does: 'Practice flag', keys: ['C'], pad: ['down'], mode: 'run' },
  menu: { does: 'Menu', keys: ['Esc'], pad: ['start'], mode: 'run' },

  shift: { does: 'Move', keys: ['WASD', 'Arrows'], pad: ['stick', 'dpad'], mode: 'build' },
  place: { does: 'Place', keys: ['Space'], pad: ['ok'], mode: 'build' },
  away: { does: 'Delete', keys: ['X'], pad: ['left'], mode: 'build' },
  piece: { does: 'Select piece', keys: ['Q', 'E'], pad: ['l1', 'r1'], mode: 'build' },
  turn: { does: 'Turn', keys: ['R'], pad: ['right stick'], mode: 'build' },
  undo: { does: 'Undo', keys: ['Z'], pad: ['top'], mode: 'build' },
  done: { does: 'Done', keys: ['Tab'], pad: ['back'], mode: 'build' },

  drop: { does: 'Drop', keys: ['S', '↓'], pad: ['stick down'] },
  answer: { does: 'Play as somebody new', keys: ['Enter'], pad: ['west'] },
  dance: { does: 'Dance', keys: ['F'], pad: ['right stick up'] },
  gesture: { does: 'Small gestures', keys: ['G'], pad: ['right stick'] },
  character: { does: 'Change character', keys: ['Q', 'E'], pad: ['l2', 'r2'] },
} as const satisfies Record<string, Control>;
export type ControlName = keyof typeof CONTROLS;

/** What the menu shows for running, or for building. */
export const controlsOf = (mode: Mode): ControlName[] => (Object.keys(CONTROLS) as ControlName[]).filter(name => (CONTROLS[name] as Control).mode === mode);

/** What the player is using right now: the name of the gamepad, null = the keyboard. */
export const inHand: { pad: string | null } = { pad: null };

/** Where that is on this gamepad. */
export const partOf = (place: PadPlace, id: string): PadPart => (place === 'ok' || place === 'back' ? labels(id)[place] : place);
/** The cap for a place on this gamepad. */
export const padCap = (place: PadPlace, id: string): `${PadKind} ${PadPart}` => `${padKind(id)} ${partOf(place, id)}`;

/** The caps to show for something, for what is in hand. Empty if the gamepad can't do it. */
export function capsFor(name: ControlName, pad = inHand.pad): string[] {
  const control: Control = CONTROLS[name];
  return pad === null ? [...control.keys] : control.pad.map(part => padCap(part, pad));
}

/** How to use a power-up, with a picture instead of the word: 'Hold jump in the air' → 'Hold [Space] in the air'. */
export const withJumpCap = (how: string, pad = inHand.pad): string => how.replace(/\bjump\b/i, `[${capsFor('jump', pad)[0]}]`);
