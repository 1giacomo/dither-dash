import type { InputFrame } from '../core/types';

/** Physical keys, so WASD sits in the same place on every keyboard layout. */
const KEYS: Record<string, keyof InputFrame> = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  Space: 'jump',
  ShiftLeft: 'run', ShiftRight: 'run',
};

export class Keyboard {
  private held = new Set<string>();
  constructor(target: Window = window) {
    target.addEventListener('keydown', e => {
      if (!(e.code in KEYS) || isTyping(e.target)) return;
      e.preventDefault();
      this.held.add(e.code);
    });
    target.addEventListener('keyup', e => this.held.delete(e.code));
    // keys let go while another window is in front never send a keyup
    target.addEventListener('blur', () => this.held.clear());
  }
  read(): InputFrame {
    const f: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
    for (const code of this.held) f[KEYS[code]!] = true;
    f.jump ||= f.up; // W and ↑ jump as well
    return f;
  }
}

function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.matches('input:not([type=range]):not([type=checkbox]), textarea, select') || t.isContentEditable);
}
