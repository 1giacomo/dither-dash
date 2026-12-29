import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { CLEAR, Frame } from '../frame';
import { COAT } from './coat';
import { chain, eye, layer, moodOf, now, wave } from './kit';

/** The ghost of a fox. Runs in the background, and nobody remembers starting it. */
const HEAD = [
  '.aa.....aa....',
  '.aea...aea....',
  '.aeea.aeea....',
  '.aaaaaaaaa....',
  'aaaaaaaaaaa...',
  'aaaaaaaaaaa...',
  'aaaaaaaaaaaa..',
  'laaaaaaaaaaaan',
  'wwlaaaalwwwww.',
  '.wwwwwwwwwwn..',
  '...wwwwwww....',
];
const TAIL = [1, 1.7, 2.4, 2.9, 3, 2.7, 2, 1.1];
const FLAME = [['..a.', '.aa.', 'awwa', 'awea', '.aa.'], ['.a..', '.aa.', 'awwa', 'aewa', '.aa.']];

export const daemon: Creature = {
  id: 'daemon', name: 'Daemon', ...COAT.ghost, offset: 139.5, back: 1, onWall: 2,
  dance: { tempo: 1.6, steps: ['float', 'chorus', 'wave', 'negative'] },
  legs: { walk: { stride: 20, stance: 10, lift: 2 }, run: { stride: 32, stance: 10, lift: 3 }, front: 8, stand: [2, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', fast = Math.abs(pose.speed), b = new Frame();
    // floats, but keeps one tip on the ground for the paperwork
    const hover = Math.round(1.2 + wave(pose, 0.45) * 0.9) + pose.stretch - (pose.thud > 0.4 ? 2 : 0), y = -4 - hover;
    const tail = chain(1 - Math.round(pose.glitch * 4 * fast), 10 - hover, TAIL.length, 1.7, i => 0.1 + pose.rise * 1.1 + i * 0.25 * (1 - fast * 0.8) + 0.24 * wave(pose, 0.5 + fast, -i * 0.12));
    tail.slice(1).forEach(([x, ty], i) => b.disc(x, ty, TAIL[i]!, i > 5 ? 'w' : i > 4 ? 'l' : 'a', i > 4 ? 'w' : 'c'));
    // fog where the legs used to be. It drifts off backwards
    const drift = (row: number): number => Math.round((-pose.drag * 0.16 + 0.35 * wave(pose, 0.8, row * 0.09)) * Math.max(0, row - 7)), body = new Frame();
    for (let x = 1; x < 9; x++) {
      const hem = x === 5 ? 13 : Math.min(13, Math.round(11.2 + 1.8 * Math.sin(x * 1.7 + pose.clock * 5)));
      for (let row = 5 - hover; row <= hem; row++) if (row > 7 || x > 1) body.stamp([row > 11 ? 'e' : row > 9 ? 'c' : x > 5 && row < 9 ? 'w' : 'a'], x + drift(row), row);
    }
    layer(b, body);
    const head = new Frame();
    head.stamp(HEAD, -2 + (move === 'run' ? 1 : 0), y);
    layer(b, head);
    // comes and goes, line by line
    const gone = pose.clock && move !== 'win' && move !== 'hurt' ? (now(pose, 4.4, 1.3, 1) ? 0.5 : 0.08) * Math.min(1, pose.glitch * 1.4) : 0, beat = Math.floor(pose.clock * 7);
    if (gone) b.each((x, row) => { if (row < 13 && noise(row + 40, beat) < gone) b.set(x, row, CLEAR); });
    // the eyes stay
    const dx = move === 'run' ? 2 : 0, mood = moodOf(pose, 'half', 'half'), look: [number, number] = [move === 'idle' && now(pose, 5, 1.4) ? -1 : 1, air ? pose.rise : 0];
    eye(b, 1 + dx, y + 4, 3, 3, mood, { look, lid: 'e' }); eye(b, 5 + dx, y + 4, 3, 3, mood, { look, lid: 'e' });
    f.add(b);
    // fox fire goes ahead of nobody: it follows
    if (move !== 'hurt') {
      const a = pose.clock * 1.1, fire = new Frame();
      fire.stamp(FLAME[Math.floor(pose.clock * 6) % 2]!, Math.round(-12 + Math.cos(a) * 3 - pose.drag), Math.round(-10 + Math.sin(a * 1.3) * 2 + pose.rise * -3));
      f.add(fire);
    }
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.sin((age / 0.9) * Math.PI) * 9) : 0, facing: age > 0.3 && age < 0.6 ? -1 : 1, stretch: 0 }),
  // simply goes up
  scatter: (_x, y, a, b) => ({ wait: Math.max(0, 13 - y) * 0.004, vx: Math.sin(y * 0.8) * 12 + (a - 0.5) * 6, vy: -30 - b * 24, fall: -20 }),
};
