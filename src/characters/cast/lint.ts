import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { footAt, type Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, slip, wave, type Mood } from './kit';

/** A dust bunny. Look away for a second and there are more of them. */
const HOP: Gait = { stride: 20, stance: 9, lift: 3 }, LEAP: Gait = { stride: 40, stance: 11, lift: 6 };

const KID = ['a..a', 'a..a', 'aaaa', 'anan', 'baab'];

/** A ball whose edge is never the same twice. */
function fluff(f: Frame, cx: number, cy: number, r: number, beat: number, wild: number, letter: string, under: string): void {
  f.disc(cx, cy, r, letter, under);
  const n = Math.round(r * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, far = r + 0.4 + noise(beat + i, 3) * wild;
    if (noise(beat * 3 + i, 8) < 0.6) f.set(Math.round(cx + Math.cos(a) * far), Math.round(cy + Math.sin(a) * far), i % 3 ? MAIN : SHADE);
  }
}

export const lint: Creature = {
  id: 'lint', name: 'Lint', ...COAT.dust, offset: 21.7, back: 1, onWall: 1,
  dance: { tempo: 2.7, steps: ['hop', 'chorus', 'twist', 'squash'] },
  legs: { walk: HOP, run: LEAP, front: 6, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, hopping = move === 'walk' || move === 'run', gait = move === 'run' ? LEAP : HOP;
    const foot = hopping ? footAt(pose.distance, gait, 4) : { x: 0, lift: 0 }, air = move === 'jump' || move === 'fall', flying = foot.lift > 0 || air;
    const lift = foot.lift, beat = pose.clock ? Math.floor(pose.clock * 8) : 0, wild = 0.5 + pose.glitch * 0.8;

    // the small ones come after, one hop behind each other
    const small = move === 'hurt' ? 0 : move === 'win' ? 4 : Math.round(pose.glitch * 3);
    for (let i = 0; i < small; i++) {
      if (move !== 'win' && pose.clock && noise(Math.floor(pose.clock * 0.7 + i * 0.4), i + 60) > 0.35 + pose.glitch * 0.7) continue;
      const behind = hopping ? footAt(pose.distance - (i + 1) * 7, gait, 0).lift : move === 'win' ? Math.round(Math.abs(wave(pose, 1.6, i * 0.21)) * 5) : now(pose, 2.1, 0.3, i * 0.6) ? 2 : 0;
      const x = move === 'win' ? [-7, 15, -12, 20][i]! : -6 - i * 5, y = air ? 10 + Math.round(-pose.rise * (i + 1) * 3.5) : 12 - behind;
      if (move === 'slide') { f.stamp(KID, 6 - (i % 2), 14 + i * 5); continue; }
      f.stamp(KID, x - 2 + (pose.clock ? slip(pose, 64 + i, 2) : 0), y - 3);
    }

    // feet: long ones
    if (flying) {
      f.path([[1, 10 - lift], [air ? -3 : foot.x - 4, 13 - Math.max(0, lift - 1)]], 2, 'e');
      f.path([[6, 10 - lift], [air ? 4 : foot.x + 3, 13 - Math.max(0, lift - 1) + (air ? 1 : 0)]], 2, 'a');
    } else {
      f.stamp(['eeee', 'eeee'], foot.x - 1, 12);
      f.stamp(['aaaa', 'aaaa'], foot.x + 5, 12);
    }
    const b = new Frame(), cy = 7 - lift + (pose.thud > 0.4 || (hopping && !flying) ? 1 : 0) - pose.stretch;
    fluff(b, -1.5, cy + 2, 1.8, beat + 50, 1, 'w', 'l');
    // ears hear everything, including what is not there
    const alert = move === 'idle' && now(pose, 3.3, 0.7), back = Math.max(0, pose.speed) * 1.1 + (move === 'jump' ? 0.5 : 0) - (move === 'fall' ? 0.25 : 0);
    for (const [i, x] of [1, 6].entries()) {
      const flick = i && alert ? 0.5 : 0, off = slip(pose, 120 + i, 3);
      b.path(chain(x + off, cy - 3, 6, 1.7, k => Math.PI / 2 + (i ? 0.16 : -0.1) - back * (0.6 + k * 0.12) + flick * k * 0.35 + 0.05 * k * wave(pose, 0.7, i * 0.3)), 2, i ? 'a' : 'c');
    }
    fluff(b, 4.5, cy, 5.2, beat, wild, 'a', 'b');
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : 'open', look: [number, number] = [1, air ? -Math.sign(pose.rise) * -1 : 0];
    // the eyes of somebody who would never multiply
    eye(b, 0, Math.round(cy) - 2, 4, 4, mood, { look, pupil: [2, 2] });
    eye(b, 5, Math.round(cy) - 2, 4, 4, mood, { look, pupil: [2, 2] });
    b.stamp(['nn', 'ww'], 4, Math.round(cy) + 2);
    f.add(b);
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.3) * Math.PI)) * 5) : 0, facing: 1, stretch: 0 }),
  // no tragedy: it only becomes several smaller ones
  scatter: (x, y) => {
    const part = Math.floor((x + 6) / 5);
    return { wait: 0, vx: (part - 2) * 17, vy: -20 - ((part * 7) % 3) * 9 + (y > 5 ? 6 : 0), fall: 90, stay: 0.15 };
  },
};
