import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { chain, eye, moodOf, now, wave } from './kit';

/** An axolotl. It keeps losing parts, presses undo, and smiles as if nothing had happened. */
const HEAD = [
  '...aaaaaaaa...',
  '.aaaaaaaaaaaa.',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  '.aaaaaaaaaaaa.',
  '...aaaaaaaa...',
];
const BODY = ['.aaaaaaa.', 'aaaaaaaaa', 'aaalllaaa', 'aaallllaa', '.aalllaa.'];
/** Everything that can go missing. */
const PARTS = ['gill', 'tail', 'eye', 'arm', 'gills', 'leg'] as const;

export const undo: Creature = {
  id: 'undo', name: 'Undo', ...COAT.axolotl, offset: 32.2, back: 2, onWall: 3,
  dance: { tempo: 2.0, steps: ['cheer', 'groove', 'wave', 'spin'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 26, stance: 8, lift: 3 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    // gone, on its way back, back
    const at = pose.clock * 1.05, phase = at % 1, victim = pose.clock && pose.glitch > 0.1 && move !== 'hurt' ? PARTS[Math.floor(at) % PARTS.length] : undefined;
    const has = (part: string): boolean => part !== victim || phase > 0.2 + pose.glitch * 0.45;
    const tone = (part: string, letter: string): string => (part === victim && phase < 0.45 + pose.glitch * 0.45 ? 'l' : letter);
    const y = 7 - pose.bob + (pose.thud > 0.4 ? 1 : 0);

    if (has('tail')) {
      const tail = chain(-1, y + 2, 6, 1.7, i => (move === 'run' ? 0.1 : -0.35) + pose.rise * 0.8 + i * 0.16 + 0.35 * wave(pose, 0.8 + pose.speed, -i * 0.14));
      f.path(tail, 3, tone('tail', 'a'));
      f.path(tail.slice(1).map(([x, ty]) => [x, ty - 2] as [number, number]), 2, tone('tail', 'd'));
    }
    if (has('leg')) leg(f, 2, 11, sliding ? { x: 8, lift: 0 } : pose.feet[0], [tone('leg', 'e').repeat(3)], 1, SHADE);
    leg(f, 6, 11, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['aaa'], 1, MAIN);
    const b = new Frame();
    b.stamp(BODY, 0, y);
    if (has('arm')) b.path([[6, y + 1], [air || move === 'win' ? 10 : 8, y + (air || move === 'win' ? -1 : 3)]], 2, tone('arm', 'c'));

    const hy = y - 8 - pose.stretch, hx = -3 + (move === 'run' ? 1 : 0);
    // gills like feathers, three on each side
    for (const side of [0, 1]) if (has(side ? 'gills' : 'gill')) for (let i = 0; i < 3; i++) {
      const rx = side ? hx + 12 - i : hx + 1 + i, ry = hy + 3 - i * 1.5, sway = wave(pose, 0.7, i * 0.12 + side * 0.4) * 0.8 - pose.rise * 1.5;
      const tx = rx + (side ? 2 : -5) - pose.drag * (side ? 0.2 : 0.6) - (side ? 0 : (2 - i) * -0.5), ty = ry - 2 - i * 1.6 - sway;
      f.path([[rx, ry], [tx, ty]], 2, tone(side ? 'gills' : 'gill', 'e'));
    }
    b.stamp(HEAD, hx, hy);
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 5.2, 1.4) ? -1 : 1, air ? pose.rise : 0];
    if (has('eye')) eye(b, hx + 2, hy + 2, 3, 3, mood, { look, pupil: [2, 2] }); else b.stamp(['n.n', '.n.', 'n.n'], hx + 2, hy + 2);
    eye(b, hx + 9, hy + 2, 3, 3, mood, { look, pupil: [2, 2] });
    b.stamp(['ee', '..'], hx + 1, hy + 5); b.stamp(['ee'], hx + 11, hy + 5);
    b.stamp(['n.....n', '.nnnnn.'], hx + 4, hy + 5);
    f.add(b);
  },
  // comes apart, and for a moment it looks like it could be put back
  scatter: (x, y, a, b) => ({ wait: ((((x + 40) >> 2) * 3 + ((y + 40) >> 2)) % 5) * 0.05, vx: (x - 4) * 2.4, vy: (y - 2) * 2 - 10 - a * 4, fall: 26 + b * 8, stay: 0.1 }),
};
