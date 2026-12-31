import './card.css';
import { PLAYER_H, PLAYER_W } from '../../core/constants';
import type { View } from '../../core/types';
import type { Creature } from '../../characters/creature';
import { drawDanceOf } from '../../characters/dance';
import { capElement } from '../../design/caps';
import { COLOR } from '../../design/palette';
import { SUNSET, withTheme } from '../../design/theme';
import { capsFor } from '../controls';

/** Seconds it stays when nobody takes it up. Doesn't count while the game stands still. */
export const STAYS = 9;
/** The portrait, in level pixels. The page shows it twice as big. */
const W = 40, H = 30, GROUND = 27;

export interface CardOptions {
  /** They want to play as the new one, right now. */
  onPlay(who: Creature): void;
  paused(): boolean;
  calm(): boolean;
}

/**
 * "Bug joins you", with a button to play as them right away. Sits at the edge of
 * the picture, takes no focus and goes away by itself, so one can simply play on.
 */
export class Card {
  private who: Creature | null = null;
  private left = 0;
  private time = 0;
  private last = 0;
  private request = 0;
  private pad: string | null = null;
  private readonly box: HTMLElement;
  private readonly g: CanvasRenderingContext2D;

  constructor(root: HTMLElement, private readonly options: CardOptions) {
    root.innerHTML = `
      <div class="joined" hidden>
        <canvas width="${W}" height="${H}" aria-hidden="true"></canvas>
        <p role="status"></p>
        <button class="button" type="button" tabindex="-1"><span></span> <i></i></button>
      </div>`;
    this.box = root.querySelector('.joined')!;
    this.g = root.querySelector('canvas')!.getContext('2d')!;
    const button = root.querySelector('button')!;
    // the keys stay with the game
    button.addEventListener('mousedown', e => e.preventDefault());
    button.addEventListener('click', () => this.accept());
    this.help(null);
  }

  get open(): boolean { return this.who !== null; }

  /** Shows the key, or the button of the gamepad with this name. */
  help(pad: string | null): void {
    this.pad = pad;
    this.box.querySelector('i')!.replaceChildren(capElement(capsFor('answer', pad)[0]!));
  }

  show(who: Creature): void {
    this.who = who;
    this.left = STAYS;
    this.time = 0;
    this.box.hidden = false;
    this.box.querySelector('p')!.textContent = `${who.name} joins you`;
    this.box.querySelector('span')!.textContent = `Play as ${who.name}`;
    this.help(this.pad);
    cancelAnimationFrame(this.request);
    this.last = performance.now();
    this.frame(this.last);
  }

  /** Play as them. False when there is nobody to say yes to. */
  accept(): boolean {
    const { who } = this;
    if (!who) return false;
    this.hide();
    this.options.onPlay(who);
    return true;
  }

  /** Not now. False when there is nobody to say no to. */
  decline(): boolean {
    const { open } = this;
    if (open) this.hide();
    return open;
  }

  hide(): void {
    this.who = null;
    this.box.hidden = true;
    this.box.querySelector('p')!.textContent = '';
    cancelAnimationFrame(this.request);
  }

  private readonly frame = (now: number): void => {
    const { who } = this, passed = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    if (!who) return;
    if (!this.options.paused()) { this.time += passed; this.left -= passed; }
    if (this.left <= 0) { this.hide(); return; }
    this.draw(who, { time: this.time, calm: this.options.calm() });
    this.request = requestAnimationFrame(this.frame);
  };
  private draw(who: Creature, view: View): void {
    const { g } = this;
    g.fillStyle = COLOR.night;
    g.fillRect(0, 0, W, H);
    g.fillStyle = COLOR.gold;
    g.fillRect(0, GROUND, W, 1);
    withTheme(SUNSET, () => drawDanceOf(g, who, (W - PLAYER_W) / 2, GROUND - PLAYER_H, 1, view));
  }
}
