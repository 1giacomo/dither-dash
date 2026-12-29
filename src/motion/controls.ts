import type { InputFrame } from '../core/types';

/**
 * Several devices as one. Whatever is on anywhere is on, and of two opposite
 * directions the newest wins, just like with two keys.
 */
export function together(...devices: { read(): InputFrame }[]): () => InputFrame {
  const last = devices.map(() => ({ x: 0, y: 0, newX: 0, newY: 0 }));
  let count = 0;
  return () => {
    const frames = devices.map(d => d.read());
    frames.forEach((f, i) => {
      const was = last[i]!, x = +f.right - +f.left, y = +f.down - +f.up;
      if (x !== was.x) { was.x = x; was.newX = ++count; }
      if (y !== was.y) { was.y = y; was.newY = ++count; }
    });
    const x = last.filter(l => l.x).sort((a, b) => b.newX - a.newX)[0]?.x ?? 0;
    const y = last.filter(l => l.y).sort((a, b) => b.newY - a.newY)[0]?.y ?? 0;
    return { left: x < 0, right: x > 0, up: y < 0, down: y > 0, jump: frames.some(f => f.jump), run: frames.some(f => f.run) };
  };
}
