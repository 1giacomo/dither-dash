import { leg, type Creature } from '../creature';
import { Frame, INK, MAIN, NIGHT, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A light bulb full of ideas. The connection could be better. */
export const volt: Creature = {
  id: 'volt', name: 'Volt', ...COAT.bulb, offset: 93.8, back: 2, onWall: 2,
  dance: { tempo: 2.2, steps: ['negative', 'float', 'spin', 'groove'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 24, stance: 8, lift: 3 }, front: 6, stand: [1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = -pose.bob - pose.stretch + (pose.thud > 0.4 ? 1 : 0), b = new Frame();
    leg(f, 2, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['nnn'], 1, SHADE);
    leg(f, 6, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['nnn'], 1, SHADE);
    // out for a moment, never more than twice a second
    const off = pose.glitch > 0.1 && move !== 'win' && (now(pose, 2.9, 0.3 + pose.glitch * 0.3) || (move === 'fall' && now(pose, 0.8, 0.2)));
    const cx = 4.5, cy = y + 1;
    b.disc(cx, cy, 6.6, 'a', 'a');
    b.stamp(['.aaaaaa.', '.aaaaaa.', '..eeee..', '.ebebee.', '..eeee..', '.ebebee.'], 1, y + 6);
    if (pose.stretch > 0) b.stamp(['..eeee..'], 1, y + 12);
    // the filament writes down what it thinks of
    const idea = move === 'win' || (move === 'idle' && now(pose, 5, 1.2, 2)), buzz = Math.round(wave(pose, 7) * pose.glitch);
    b.path([[2, cy + 4], [2, cy - 3 + buzz], [4, cy - 5 - buzz], [5, cy - 3 + buzz], [7, cy - 5], [7, cy + 4]], 1, 'e');
    b.stamp(['.ww', 'w..', 'w..'], -1, cy - 4);
    // switched off it is just grey glass
    if (off) b.each((x, yy, v) => { if (v === MAIN && yy < y + 8) b.set(x, yy, (x + yy) % 2 ? NIGHT : SHADE); });
    const mood = moodOf(pose, off ? 'wide' : 'open'), look: [number, number] = [idea ? 0 : 1, idea ? -1 : air ? pose.rise : 0];
    eye(b, 0, cy - 1, 4, 4, mood, { look, pupil: [2, 2] }); eye(b, 6, cy - 1, 4, 4, mood, { look, pupil: [2, 2] });
    b.stamp(idea ? ['nnn', 'nnn'] : ['nn'], 4, cy + 4);
    b.slip(cy - 5, cy - 3, slip(pose, 580, 4));
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
    // rays, when it has got something
    if (idea && !off) for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI, r = 9 + (pose.clock ? Math.floor(pose.clock * 5 + i) % 2 : 0);
      const px = Math.round(cx - Math.cos(a) * r), py = Math.round(cy - Math.sin(a) * r);
      f.set(px, py, INK); f.set(Math.round(cx - Math.cos(a) * (r + 1)), Math.round(cy - Math.sin(a) * (r + 1)), INK);
    }
  },
  // glass first
  scatter: (x, y, a, b) => (y < 7 ? { wait: 0, vx: (x - 4) * 8, vy: (y - 1) * 6 - 10 * a, fall: 60 } : { wait: 0.2, vx: 0, vy: 0, fall: 80 + b * 30 }),
};
