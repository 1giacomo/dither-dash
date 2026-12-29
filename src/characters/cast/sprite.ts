import type { Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip } from './kit';

/** A crab from an arcade. Was only ever given two pictures, and gets by. */
const OUT = [
  'aa.....aa',
  'a.......a',
  'aa.....aa',
  '.aaaaaaa.',
  'aaeaaaeaa',
  '.aaaaaaa.',
  '.a.a.a.a.',
  'a..a.a..a',
];
const IN = [
  '.........',
  '.aa...aa.',
  '.a.....a.',
  '.aaaaaaa.',
  'aaeaaaeaa',
  'aaaaaaaaa',
  '.a.a.a.a.',
  '..a.a.a..',
];
/** Every pixel is a big one. */
const big = (rows: readonly string[]): string[] => rows.flatMap(row => { const wide = [...row].map(c => c + c).join(''); return [wide, wide]; });
const PICTURES = [big(OUT), big(IN)] as const;

export const sprite: Creature = {
  id: 'sprite', name: 'Sprite', ...COAT.arcade, offset: 145.2, back: -1,
  dance: { tempo: 2.1, steps: ['step', 'robot', 'stomp', 'negative'] },
  legs: { walk: { stride: 20, stance: 10, lift: 0 }, run: { stride: 24, stance: 12, lift: 0 }, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', going = move === 'walk' || move === 'run' || move === 'skid', b = new Frame(), left = -8;
    const which = move === 'jump' || move === 'win' ? 0 : move === 'fall' || move === 'hurt' ? 1 : going ? mod(Math.floor(pose.distance / (move === 'run' ? 12 : 8)), 2) : Math.floor(pose.clock * (sliding ? 4 : 1.5)) % 2;
    // moves four pixels at a time, like it was taught
    const late = going ? -mod(pose.distance, 4) : 0, y = -2 + (pose.thud > 0.4 ? 2 : 0);
    b.stamp(PICTURES[which]!, left, y);
    // the lower half comes from the other picture
    if (slip(pose, 801, 3) || (move === 'idle' && now(pose, 4.6, 0.8))) { b.stamp(PICTURES[which]!.slice(10).map(r => r.replace(/./g, 'x')), left, y + 10); b.stamp(PICTURES[1 - which]!.slice(10), left, y + 10); }
    // the picture is refreshed from top to bottom, slowly enough to watch
    if (pose.clock && pose.glitch > 0.1) {
      const band = Math.floor(mod(pose.clock * 0.8, 1.6) * 16) + y;
      b.each((x, row, v) => { if (v === MAIN && row >= band && row < band + 3) b.set(x, row, SHADE); });
      b.slip(band, band + 1, -2);
    }
    // eyes on stalks
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 3.9, 1.1) ? -1 : 1, move === 'jump' ? -1 : move === 'fall' ? 1 : 0], ey = y + (which ? 1 : 0) - pose.stretch;
    for (const x of [left + 4, left + 10]) { b.stamp(['aa', 'aa', 'aa'], x + 1, ey + 3); eye(b, x, ey, 4, 4, mood, { look, pupil: [2, 2] }); }
    b.stamp(move === 'win' ? ['nn..nn', 'nnnnnn'] : ['nnnnnn'], left + 6, y + 10);
    const f = new Frame();
    f.add(b, late);
    // a hundred points, for whom?
    if (move === 'win') for (const [dx, dy] of [[-4, -6], [-4, -5], [-4, -4], [-2, -6], [-1, -6], [-2, -5], [-1, -5], [-2, -4], [-1, -4], [1, -6], [2, -6], [1, -5], [2, -5], [1, -4], [2, -4]] as const) f.set(dx, dy + y, INK);
    out.add(f);
  },
  // up, in steps
  cheer: age => ({ up: age < 0.8 ? Math.floor(Math.sin((age / 0.8) * Math.PI) * 3) * 4 : 0, facing: 1, stretch: 0 }),
  // four big pixels at a time
  scatter: (x, y) => { const cx = (x + 40) >> 2, cy = (y + 40) >> 2; return { wait: 0, vx: (cx - 10) * 12, vy: (cy - 11) * 11 - 8, fall: 20 }; },
};
