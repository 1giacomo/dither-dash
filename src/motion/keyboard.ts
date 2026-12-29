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

/** A key pressed and let go between two reads still counts, unless it is older than this. */
const TAP_MS = 120;
/** After this many ms without a read the game was not listening, for example after a death. */
const PAUSE_MS = 400;

interface Press {
  down: boolean;
  /** When it was pressed, until a read has seen it. */
  unseen: number | null;
}

/**
 * Turns keys into what the player wants right now. The newest key wins: holding
 * → and pressing ← turns at once, and letting go of ← goes back to →.
 */
export class Keyboard {
  /** Pressed keys, the newest at the end. */
  private keys = new Map<string, Press>();
  /** Was jump on in the last read? */
  private jumped = false;
  /** Jump was pressed again before the last press was seen to end. */
  private again = false;
  private lastRead = -Infinity;

  constructor(target: Window = window) {
    target.addEventListener('keydown', e => this.down(e));
    target.addEventListener('keyup', e => this.up(e));
    // Keys let go while another window, tab or frame is in front never send a keyup
    const release = () => this.release();
    target.addEventListener('blur', release);
    target.addEventListener('pagehide', release);
    target.document?.addEventListener('visibilitychange', release);
  }

  /** What is on right now. Call it once per tick: it also hands out presses that were too short to be seen. */
  read(): InputFrame {
    const f: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
    const now = performance.now();
    // the last jump ended long ago: a moment without would make a held key look like a new press
    if (now - this.lastRead > PAUSE_MS) this.again = false;
    this.lastRead = now;
    for (const [code, press] of this.keys) {
      if (press.down || now - press.unseen! < TAP_MS) {
        const key = KEYS[code]!;
        f[key] = true;
        if (key === 'left') f.right = false;
        if (key === 'right') f.left = false;
        if (key === 'down') f.up = false;
        if (key === 'up') { f.down = false; f.jump = true; } // W and ↑ jump as well
      }
      // Two presses in a row need a moment without in between, or they look like one
      if (f.jump && this.again && isJump(code)) continue;
      press.unseen = null;
      if (!press.down) this.keys.delete(code);
    }
    if (this.again) f.jump = this.again = false;
    this.jumped = f.jump;
    return f;
  }

  /** Forget every key. */
  release(): void {
    this.keys.clear();
    this.jumped = this.again = false;
  }

  private down(e: KeyboardEvent): void {
    // macOS sends no keyup for keys let go while ⌘ is down
    if (e.key === 'Meta') this.release();
    if (e.metaKey || e.ctrlKey || e.altKey) return; // a shortcut, not a move
    if (!(e.code in KEYS) || isControl(e.target)) return;
    e.preventDefault();
    if (this.keys.get(e.code)?.down) return; // key repeat
    // Still held when the window came back: fine for walking, but it is no new jump
    if (e.repeat && isJump(e.code)) return;
    if (this.jumped && isJump(e.code)) this.again = true;
    this.keys.delete(e.code); // to the end of the line
    this.keys.set(e.code, { down: true, unseen: performance.now() });
  }

  private up(e: KeyboardEvent): void {
    // Firefox presses a focused button when Space is let go
    if (this.keys.has(e.code)) e.preventDefault();
    this.letGo(e.code);
    // With both Shift keys down, Windows reports only one of them being let go
    if (e.key === 'Shift' && !e.shiftKey) { this.letGo('ShiftLeft'); this.letGo('ShiftRight'); }
  }

  private letGo(code: string): void {
    const press = this.keys.get(code);
    if (!press) return;
    press.down = false;
    if (press.unseen === null) this.keys.delete(code);
  }
}

const isJump = (code: string): boolean => KEYS[code] === 'jump' || KEYS[code] === 'up';

/** What uses these keys itself: Space presses a button, arrows move a slider, letters go into a field. */
const CONTROLS = ['button', 'a[href]', 'input', 'select', 'textarea', 'summary',
  ...['button', 'link', 'slider', 'checkbox', 'switch', 'radio', 'tab', 'option', 'menuitem', 'textbox'].map(role => `[role=${role}]`)].join(', ');

/** Does this belong to a menu or a panel? While playing, the canvas or the page itself has the focus. */
function isControl(target: EventTarget | null): boolean {
  const el = target as Partial<HTMLElement> | null;
  return !!el?.matches && (!!el.isContentEditable || el.matches(CONTROLS));
}
