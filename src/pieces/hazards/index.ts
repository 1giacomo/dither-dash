import type { PieceDef } from '../../core/types';
import { flipblock, trapblock } from './blocks';
import { crusher } from './crusher';
import { flame, leaper } from './fire';
import { rimmed } from './parts';
import { pendulum } from './pendulum';
import { saw, sawarm, sawtrack } from './saws';
import { laser, turret } from './shooters';
import { spikeball } from './spikeball';
import { popspikes, spikes } from './spikes';

/** Everything that kills, from the gentlest to the meanest. */
export const HAZARDS: PieceDef<any>[] = [
  spikes, popspikes, spikeball, saw, trapblock, flame, flipblock, leaper,
  crusher, laser, sawtrack, turret, pendulum, sawarm,
].map(def => rimmed<any>(def));
