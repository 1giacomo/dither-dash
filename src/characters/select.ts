import '../design/ui.css';
import './select.css';
import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { CharacterDef, PlayerState, View } from '../core/types';
import { bayer, ditherField } from '../design/dither';
import { COLOR } from '../design/palette';
import { CHARACTERS, drawWin } from '.';

/** One portrait in level pixels. The page shows it 2, 3 or 4 times as big. */
const W = 44, H = 40, GROUND = 34, LEFT = (W - PLAYER_W) / 2, TOP = GROUND - PLAYER_H;
const SPEED = 130;
/** How long a picked character celebrates, in seconds. */
const CHEER = 1.6;

const STANDING: PlayerState = {
  x: 0, y: TOP, vx: 0, vy: 0, facing: 1, grounded: true, groundPiece: 0, groundPart: 0,
  coyote: 0, buffer: 0, jumpHeld: false, jumping: false, running: false, wall: 0, sliding: false, dead: false, finished: false,
};

/** A small sunset for everyone to stand in front of. */
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  ditherField(canvas.getContext('2d')!, W, H, [COLOR.night, COLOR.plum, COLOR.crimson, COLOR.red, COLOR.orange], (x, y) => {
    const sun = Math.hypot(x + 0.5 - W / 2, y - GROUND) < 21;
    return sun ? 1.6 + (y / GROUND) * 2 : (y / GROUND) ** 2 * 1.3;
  });
  return canvas;
}

/** The ground rolls by under a running character. */
function drawGround(g: CanvasRenderingContext2D, travelled: number): void {
  g.fillStyle = COLOR.gold;
  g.fillRect(0, GROUND, W, 2);
  for (let x = 0; x < W; x++) for (let y = GROUND + 2; y < H; y++) {
    g.fillStyle = bayer((x + travelled) & 7, y & 7) < (y - GROUND) / 7 ? COLOR.red : COLOR.orange;
    g.fillRect(x, y, 1, 1);
  }
}

const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.matches('input, textarea, select') || t.isContentEditable);

/**
 * Three live portraits to pick a character from: mouse, arrow keys and Enter,
 * or 1 to 3. Focuses the current one, so the arrow keys work straight away.
 * Brings no title: put it under one.
 */
export function mountCharacterSelect(
  root: HTMLElement,
  options: { current: string; onPick(character: CharacterDef): void },
): { destroy(): void } {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = document.createElement('div');
  wrap.className = 'character-select';
  wrap.innerHTML = `
    <div class="character-cast" role="group" aria-label="Pick a character"></div>
    <p class="hint">They all play the same, so pick the one you like.
      <span class="character-keys">Use the arrow keys and Enter, or press 1, 2 or 3.</span></p>`;
  const cast = wrap.firstElementChild!, sunset = backdrop();

  const cards = CHARACTERS.map((character, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button character-card';
    button.setAttribute('aria-keyshortcuts', String(i + 1));
    button.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><span></span><kbd aria-hidden="true">${i + 1}</kbd>`;
    button.querySelector('span')!.textContent = character.name;
    cast.append(button);
    const card = { character, button, g: button.querySelector('canvas')!.getContext('2d')!, travelled: 0, pickedAt: -Infinity };
    button.addEventListener('click', () => pick(card));
    return card;
  });
  type Card = (typeof cards)[number];

  const mark = (id: string) => cards.forEach(c => c.button.setAttribute('aria-pressed', String(c.character.id === id)));
  let time = 0;
  function pick(card: Card): void {
    mark(card.character.id);
    card.pickedAt = time;
    options.onPick(card.character);
  }

  function draw(card: Card, passed: number, view: View): void {
    const { g, button, character } = card, cheering = time - card.pickedAt;
    const running = !view.calm && button.matches(':hover, :focus-visible');
    g.drawImage(sunset, 0, 0);
    if (cheering < CHEER) {
      drawGround(g, Math.round(card.travelled));
      drawWin(g, character, LEFT, TOP, cheering, view);
      return;
    }
    if (running) card.travelled += SPEED * passed;
    const x = Math.round(card.travelled);
    drawGround(g, x);
    g.save();
    g.translate(LEFT - x, 0);
    character.draw(g, running ? { ...STANDING, x, vx: SPEED, running: true } : { ...STANDING, x }, view);
    g.restore();
  }

  let last = performance.now(), request = 0;
  const frame = (now: number): void => {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!wrap.getClientRects().length) return; // hidden
    time += passed;
    for (const card of cards) draw(card, passed, { time, calm: calm.matches });
  };

  // these keys belong to the portraits while one of them has the focus, not to the game behind
  wrap.addEventListener('keydown', e => {
    const at = cards.findIndex(c => c.button === document.activeElement);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
    if (at >= 0 && step) {
      e.preventDefault();
      cards[(at + step + cards.length) % cards.length]!.button.focus();
    }
    if (step || e.key === 'Enter' || e.code === 'Space') e.stopPropagation();
  });
  const onNumber = (e: KeyboardEvent): void => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || !wrap.getClientRects().length) return;
    const card = cards[Number(e.key) - 1];
    if (!card) return;
    card.button.focus();
    pick(card);
  };
  addEventListener('keydown', onNumber);

  mark(options.current);
  root.append(wrap);
  (cards.find(c => c.character.id === options.current) ?? cards[0]!).button.focus({ preventScroll: true });
  request = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(request);
      removeEventListener('keydown', onNumber);
      wrap.remove();
    },
  };
}
