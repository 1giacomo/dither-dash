import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, INK, NIGHT } from '../frame';
import { COAT } from './coat';
import { mod, moodOf, now, wave } from './kit';

/** A cat typed on a very old screen. Black fur, green characters, and somebody is still typing. */
const TYPE: Record<string, readonly string[]> = {
  '/': ['..a', '..a', '.a.', 'a..', 'a..'], '\\': ['a..', 'a..', '.a.', '..a', '..a'], _: ['...', '...', '...', '...', 'aaa'], '|': ['.a.', '.a.', '.a.', '.a.', '.a.'],
  '(': ['.aa', 'a..', 'a..', 'a..', '.aa'], ')': ['aa.', '..a', '..a', '..a', 'aa.'], '~': ['...', '...', 'aa.', '.aa', '...'], S: ['.aa', 'a..', '.a.', '..a', 'aa.'], J: ['..a', '..a', '..a', 'a.a', '.a.'],
  '#': ['a.a', 'aaa', 'a.a', 'aaa', 'a.a'], '?': ['aa.', '..a', '.a.', '...', '.a.'], '%': ['a.a', '..a', '.a.', 'a..', 'a.a'], '@': ['aaa', 'a.a', 'aaa', 'a..', 'aaa'], '&': ['.a.', 'a.a', '.a.', 'a.a', '.aa'],
  v: ['...', '...', 'a.a', '.a.', '...'], w: ['...', '...', 'a.a', 'aaa', '...'], u: ['...', 'a.a', 'a.a', 'a.a', 'aaa'], ' ': [],
};
const WRONG = ['#', '?', '%', '@', '&'];

export const tty: Creature = {
  id: 'tty', name: 'Tty', ...COAT.terminal, offset: 148.7, back: 0, onWall: 0,
  dance: { tempo: 1.9, steps: ['shuffle', 'groove', 'headstand', 'step'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, going = move === 'walk' || move === 'run', air = move === 'jump' || move === 'fall', left = -9, y = -3 - (pose.stretch > 0 ? 1 : 0) + (pose.thud > 0.4 ? 2 : 0);
    // black where there is cat
    for (let row = y; row <= 13; row++) for (let x = left; x <= 9; x++) {
      const k = row - y, ear = k < 5 && (x < 0 ? Math.abs(x + 5.5) > k * 0.7 + 0.6 : Math.abs(x - 5.5) > k * 0.7 + 0.6);
      if (!ear) f.set(x, row, NIGHT);
    }
    const stride = going ? mod(Math.floor(pose.distance / 5), 4) : air ? 1 : 0;
    const legs = [['u', '_', 'u'], ['/', '_', '\\'], ['|', '_', '|'], ['\\', '_', '/']][stride]!, mouth = move === 'win' ? 'w' : 'v';
    const lines = [['/', '\\', '_', '/', '\\'], ['(', '', mouth, '', ')'], ['(', ...legs, ')']], beat = Math.floor(pose.clock * 8);
    // typed again from the start every now and then
    const t = mod(pose.clock, 8.5), shown = move === 'idle' && pose.clock && pose.glitch > 0.1 && t > 6.8 ? Math.floor((t - 6.8) * 9) : 99;
    const cell = (line: number, col: number): [number, number] => [left + col * 4, y + line * 6 + (line === 2 && y < -3 ? 1 : 0)];
    lines.forEach((line, j) => line.forEach((character, i) => {
      const at = j * 5 + i, [x, top] = cell(j, i);
      if (!character || at > shown) return;
      if (at === shown) return f.stamp(['www', 'www', 'www', 'www', 'www'], x, top);
      const odd = pose.clock && noise(beat, 811 + at) < pose.glitch * 0.09;
      f.stamp((TYPE[odd ? WRONG[Math.floor(noise(beat, 830 + at) * 5)]! : character]!).map(r => (j === 2 && character === '_' ? r.replace(/a/g, 'e') : r)), x, top);
    }));
    // the eyes are characters too: o - ^ x
    const mood = moodOf(pose, 'open'), look = [move === 'idle' && now(pose, 5, 1.6) ? -1 : 1, air ? Math.sign(pose.rise) : 0] as const, [, top] = cell(1, 0);
    for (const x of [left + 3, left + 11]) {
      const rows = mood === 'dead' ? ['w..w', '.ww.', '.ww.', 'w..w'] : mood === 'happy' ? ['.ww.', 'w..w'] : mood === 'shut' ? ['', '', 'wwww'] : ['wwww', 'wwww', 'wwww', 'wwww'];
      f.stamp(rows, x + (x < 0 ? 1 : 0), top + (mood === 'happy' ? 1 : 0));
      if (mood === 'open' || mood === 'wide') f.stamp(mood === 'wide' ? ['n'] : ['nn', 'nn'], x + (x < 0 ? 1 : 0) + (look[0] > 0 ? 2 : 0), top + 1 + look[1]);
    }
    // its tail changes its mind about which letter it is
    if (move !== 'hurt') {
      const tail = new Frame(), letter = going ? '~' : wave(pose, 0.6) > 0 ? 'S' : 'J', tx = left - 5 - Math.round(Math.max(0, pose.speed) * pose.glitch * 3), ty = 7 + Math.round(pose.rise * -2);
      for (let k = 0; k < (going ? 3 : 1); k++) tail.stamp(TYPE[letter]!, tx - k * 4, ty + (going ? Math.round(wave(pose, 1.6, k * 0.3)) : 0));
      f.add(tail);
    }
    // the cursor waits. It always waits
    if (shown === 99 && move === 'idle' && (!pose.clock || Math.floor(pose.clock * 1.6) % 2)) for (let i = 0; i < 3; i++) f.set(left - 5 + i, 13, INK);
  },
  cheer: age => ({ up: age < 0.6 ? Math.round(Math.sin((age / 0.6) * Math.PI) * 5) : 0, facing: 1, stretch: 0 }),
  // falls like green rain
  scatter: (x, _y, a, b) => { const col = (x + 41) >> 2; return { wait: ((col * 7) % 5) * 0.06, vx: 0, vy: 0, fall: 90 + ((col * 3) % 4) * 40 + a * 4, stay: b * 0.2 }; },
};
