import { COLOR } from './palette';

/** Cheap repeatable noise, 0 ≤ n < 1. Same numbers in, same number out. */
export function noise(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Tear a finished frame: horizontal slices jump sideways and a few leave
 * coloured streaks. amount 0 = untouched, 1 = falling apart.
 */
export function glitch(g: CanvasRenderingContext2D, amount: number, time: number): void {
  if (amount <= 0) return;
  const { width: w, height: h } = g.canvas;
  const frame = Math.floor(time * 24); // jumps, doesn't slide
  const slices = Math.round(3 + amount * 14);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < slices; i++) {
    if (noise(frame, i) > 0.35 + amount * 0.6) continue;
    const y = Math.floor(noise(frame + 7, i) * h), tall = 1 + Math.floor(noise(frame + 13, i) * (4 + amount * 18));
    const shift = Math.round((noise(frame + 29, i) - 0.5) * amount * 60);
    g.drawImage(g.canvas, 0, y, w, tall, shift, y, w, tall);
    if (noise(frame + 41, i) < 0.4) {
      g.fillStyle = [COLOR.red, COLOR.gold, COLOR.plum, COLOR.ink][Math.floor(noise(frame + 53, i) * 4)]!;
      g.fillRect(Math.floor(noise(frame + 61, i) * w), y, Math.floor(8 + noise(frame + 71, i) * 60), 1);
    }
  }
  g.restore();
}
