import '../design/ui.css';
import './select.css';
import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { CharacterDef, PlayerState, View } from '../core/types';
import { capSentence } from '../design/caps';
import { bayer, ditherField } from '../design/dither';
import { COLOR } from '../design/palette';
import { SUNSET, withTheme } from '../design/theme';
import { createPlayer } from '../sim/world';
import { CHARACTERS, drawWin } from '.';

/** One portrait in level pixels. The page shows it 2 or 3 times as big. */
const W = 48, H = 30, GROUND = 26, LEFT = (W - PLAYER_W) / 2, TOP = GROUND - PLAYER_H;
const SPEED = 130;
/** How long a picked character celebrates, in seconds. */
const CHEER = 1.6;
/** How many portraits are drawn in one picture, on top of the one under the mouse. */
const TURNS = 10;

const STANDING: PlayerState = { ...createPlayer({ x: 0, y: TOP }), grounded: true };

/** A small sunset for everyone to stand in front of. */
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  ditherField(canvas.getContext('2d')!, W, H, [COLOR.night, COLOR.plum, COLOR.crimson, COLOR.red, COLOR.orange], (x, y) => {
    const sun = Math.hypot(x + 0.5 - W / 2, y - GROUND) < 19;
    return sun ? 1.3 + (y / GROUND) * 1.6 : (y / GROUND) ** 2 * 1.2;
  });
  return canvas;
}

/** The ground rolls by under a running character. */
function drawGround(g: CanvasRenderingContext2D, travelled: number): void {
  g.fillStyle = COLOR.gold;
  g.fillRect(0, GROUND, W, 1);
  for (let x = 0; x < W; x++) for (let y = GROUND + 1; y < H; y++) {
    g.fillStyle = bayer((x + travelled) & 7, y & 7) < (y - GROUND) / 5 ? COLOR.red : COLOR.orange;
    g.fillRect(x, y, 1, 1);
  }
}

/**
 * Live portraits of `who`, or of everybody there is. Tab, arrow
 * keys, Home and End move, Enter and Space pick. Brings no title: put it under one.
 */
export function mountCharacterSelect(
  root: HTMLElement,
  options: { current: string; who?: readonly CharacterDef[]; onPick(character: CharacterDef): void },
): { destroy(): void } {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const grid = document.createElement('div'), who = options.who ?? CHARACTERS;
  grid.className = 'character-select';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Character');
  grid.style.setProperty('--count', String(who.length));
  const sunset = backdrop();

  const cards = who.map(character => {
    const button = document.createElement('button'), canvas = document.createElement('canvas'), name = document.createElement('span');
    button.type = 'button';
    button.className = 'button character-card';
    canvas.width = W; canvas.height = H;
    canvas.setAttribute('aria-hidden', 'true');
    name.textContent = character.name;
    button.append(canvas, name);
    grid.append(button);
    const card = { character, button, g: canvas.getContext('2d')!, travelled: 0, pickedAt: -Infinity };
    button.addEventListener('click', () => {
      mark(character.id);
      card.pickedAt = time;
      options.onPick(character);
    });
    return card;
  });
  type Card = (typeof cards)[number];

  const mark = (id: string) => cards.forEach(c => c.button.setAttribute('aria-pressed', String(c.character.id === id)));
  let time = 0;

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

  let last = performance.now(), request = 0, turn = 0;
  const frame = (now: number): void => {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!grid.getClientRects().length) return; // hidden
    time += passed;
    // a big collection takes turns, only whoever has the attention moves in every picture
    turn = (turn + TURNS) % cards.length;
    withTheme(SUNSET, () => cards.forEach((card, i) => {
      if ((i - turn + cards.length) % cards.length < TURNS || time - card.pickedAt < CHEER || card.button.matches(':hover, :focus-visible')) draw(card, passed, { time, calm: calm.matches });
    }));
  };

  grid.addEventListener('keydown', e => {
    const at = cards.findIndex(c => c.button === document.activeElement);
    if (at < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const perRow = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - perRow, ArrowDown: at + perRow, Home: 0, End: cards.length - 1 }[e.key];
    if (to === undefined && !['Enter', ' ', 'Tab'].includes(e.key)) return;
    // these keys belong to the portraits while one of them has the focus, not to the game behind
    e.stopPropagation();
    if (to === undefined) return;
    e.preventDefault();
    cards[to]?.button.focus();
  });

  const hint = document.createElement('p');
  hint.className = 'hint character-hint';
  hint.append(...capSentence('[F] makes them dance, here and in the game.'));
  grid.append(hint);

  mark(options.current);
  root.append(grid);
  request = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(request);
      grid.remove();
    },
  };
}
