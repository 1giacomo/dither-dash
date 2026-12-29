import { asleep } from '../characters';
import type { CharacterDef } from '../core/types';
import { createPlayer } from '../sim/world';

/** Level pixels that fit into the icon, how big each of them is, and where the character stands in it. */
const ROOM = 20, SCALE = 2, AT = { x: 8, y: 5 };
/** Pixels off the ground, one picture after the other, when somebody comes back. */
const JUMP = [0, 3, 5, 5, 3, 0, 2, 0], FRAME_MS = 70;

/** One picture of the icon: who, whether they sleep, and how far off the ground they are. */
export type PaintIcon = (character: CharacterDef, sleeping: boolean, up: number) => void;

/** Paints into <link rel="icon">. */
export function iconPainter(doc: Document): PaintIcon {
  const canvas = doc.createElement('canvas'), g = canvas.getContext('2d')!, link = doc.querySelector<HTMLLinkElement>('link[rel=icon]');
  canvas.width = canvas.height = ROOM * SCALE;
  return (character, sleeping, up) => {
    if (!link) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    // standing, without breathing or tearing: this is one still picture
    const player = { ...createPlayer({ x: AT.x, y: AT.y - up }), grounded: up === 0, vy: up ? -100 : 0 };
    (sleeping ? asleep(character) : character).draw(g, player, { time: 1, calm: true });
    link.href = canvas.toDataURL();
  };
}

/**
 * Your character waits in the browser tab: asleep while you look at something
 * else, and with a jump when you come back.
 */
export class Tab {
  private who: CharacterDef | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private doc: Pick<Document, 'hidden' | 'addEventListener'>, private paint: PaintIcon, private calm: () => boolean) {
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) this.still(); else this.jump(); });
  }

  /** Call it as often as you like: it only paints when it is somebody else. */
  show(character: CharacterDef): void {
    if (this.who?.id === character.id) return;
    this.who = character;
    this.still();
  }
  private still(): void {
    clearInterval(this.timer);
    if (this.who) this.paint(this.who, this.doc.hidden, 0);
  }
  private jump(): void {
    this.still();
    if (this.calm()) return;
    let i = 0;
    this.timer = setInterval(() => {
      if (this.who) this.paint(this.who, false, JUMP[++i]!);
      if (i >= JUMP.length - 1) clearInterval(this.timer);
    }, FRAME_MS);
  }
}
