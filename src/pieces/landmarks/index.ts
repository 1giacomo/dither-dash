import type { PieceDef } from '../../core/types';
import { balloon } from './balloon';
import { crane } from './crane';
import { daybreak } from './daybreak';
import { glowcap } from './glowcap';
import { gondola } from './gondola';
import { invaders } from './invaders';
import { giant } from './giant';
import { lamp } from './lamp';
import { laundry } from './laundry';
import { paternoster } from './paternoster';
import { ring } from './ring';
import { sapling } from './sapling';
import { scales } from './scales';
import { sign } from './sign';
import { soda } from './soda';
import { train } from './train';
import { tide } from './tide';
import { windows } from './window';

/** One thing for every map that no other map has. Where they are is up to src/maps/layouts.ts. */
export const LANDMARKS: PieceDef<any>[] = [
  daybreak, scales, sapling, train, balloon, sign,
  soda, crane, gondola, glowcap, invaders, ring,
  windows, giant, tide, paternoster, lamp,
  laundry,
];
