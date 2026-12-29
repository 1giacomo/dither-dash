import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { footAt, type Gait } from '../pose';
import { COAT } from './coat';
import { eye, mod, moodOf, slip, wave, type Mood } from './kit';

/** A tin frog. Runs on time, then runs down, and winds itself up again. */
const LID = [
  '..aaaaaaaaaa..',
  '.aaaaaaaaaaaa.',
  'aawwaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaab',
];
const PAN = [
  'eaeaeaeaeaeaea',
  'aaaaaaaaaaaaab',
  '.baaaaaaaaabb.',
];
const KEY = [['.ee.', 'e..e', 'e..e', '.ee.', '.ee.', 'e..e', 'e..e', '.ee.'], ['....', '.ee.', 'e..e', '.ee.', '.ee.', 'e..e', '.ee.', '....'], ['....', '....', '....', 'eeee', 'eeee', '....', '....', '....'], ['....', '.ee.', 'e..e', '.ee.', '.ee.', 'e..e', '.ee.', '....']];
const HOP: Gait = { stride: 18, stance: 9, lift: 3 }, LEAP: Gait = { stride: 36, stance: 11, lift: 6 };

export const cron: Creature = {
  id: 'cron', name: 'Cron', ...COAT.tin, offset: 154.4, back: 1, onWall: 1,
  dance: { tempo: 2.8, steps: ['robot', 'hop', 'spin', 'shuffle'] },
  legs: { walk: HOP, run: LEAP, front: 7, stand: [-1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', hopping = move === 'walk' || move === 'run', gait = move === 'run' ? LEAP : HOP;
    // seven seconds of spring, the last two for winding
    const t = mod(pose.clock, 7), left = move === 'idle' && pose.clock ? Math.max(0, 1 - t / 5) : 1, winding = move === 'idle' && pose.clock > 0 && t > 5.4;
    const foot = hopping ? footAt(pose.distance, gait, 4) : { x: 0, lift: 0 }, tick = Math.sign(Math.sin(pose.clock * 26)) * (winding ? 1 : 0);
    const nod = move === 'idle' && left > 0 && !winding ? Math.round(Math.abs(wave(pose, 1.2 * (0.4 + left * 0.6))) * left * 1.4) : 0, y = 5 - foot.lift - nod + (pose.thud > 0.4 || (left === 0 && !winding) ? 1 : 0);
    // springs for legs
    const feet = hopping ? [{ x: foot.x - 5, lift: Math.max(0, foot.lift - 2) }, { x: foot.x + 1, lift: Math.max(0, foot.lift - 1) }] : sliding ? [{ x: 7, lift: 0 }, { x: 7, lift: 4 }] : pose.feet;
    if (move === 'walk') feet[0]!.lift = 0;
    leg(f, 0, Math.min(11, y + 8), feet[0]!, ['.aaa', 'eeee'], 1, SHADE);
    leg(f, 6, Math.min(11, y + 8), feet[1]!, ['aaa', 'eee'], 1, SHADE);
    // the key. Forwards while it runs, backwards while it winds
    const turn = winding ? -pose.clock * 14 : hopping ? pose.distance * 0.25 : pose.clock * 5 * left;
    f.path([[-6, y + 4], [-9, y + 4]], 1, 'e');
    f.stamp(KEY[mod(Math.floor(turn), 4)]!, -13 + slip(pose, 841, 3), y);
    // sometimes the lid comes open. There is nothing in there but a spring
    const open = move === 'win' ? 3 : winding ? 0 : (pose.glitch > 0.1 && pose.clock && mod(pose.clock, 3.7) < 0.5 ? 1 + Math.round(pose.glitch * 3) : 0) + pose.stretch + (air ? Math.max(0, Math.round(pose.rise * 2)) : 0);
    f.stamp(PAN, -5, y + 5);
    for (let k = 0; k < open; k++) f.stamp([k % 2 ? '..e..e..e..e..' : '.e..e..e..e...'], -5, y + 4 - k);
    const b = new Frame(), ly = y - open;
    b.stamp(LID, -5, ly);
    for (const x of [-2, 5]) b.disc(x + 0.5, ly - 1.5, 2.7, 'a');
    const mood: Mood = moodOf(pose, winding ? 'wide' : left < 0.3 ? 'half' : 'open'), look: [number, number] = [winding ? 0 : 1, air ? pose.rise : 0];
    eye(b, -4 + 1, ly - 3, 4, 4, left === 0 && !winding && move === 'idle' && !pose.blink ? 'shut' : mood, { look, pupil: [2, 2], lid: 'a' });
    eye(b, 4, ly - 3, 4, 4, left === 0 && !winding && move === 'idle' && !pose.blink ? 'shut' : mood, { look, pupil: [2, 2], lid: 'a' });
    b.stamp(['nnnnnnnnnn'], -2, ly + 4);
    f.add(b, tick);
  },
  // springs, literally
  cheer: age => ({ up: age < 1.2 ? Math.round(Math.abs(Math.sin(age * 7.8)) * 6 * (1.2 - age)) : 0, facing: 1, stretch: 0 }),
  // lid up, everything else sideways
  scatter: (x, y, a, b) => (y < 8 ? { wait: 0, vx: (x - 2) * 2, vy: -60 - a * 8, fall: 150 } : { wait: 0.04, vx: (x - 2) * 7, vy: -14 * b, fall: 130 }),
};
