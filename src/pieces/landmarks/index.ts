import type { PieceDef } from '../../core/types';
import { balloon } from './balloon';
import { crane } from './crane';
import { daybreak } from './daybreak';
import { glowcap } from './glowcap';
import { gondola } from './gondola';
import { invaders } from './invaders';
import { sapling } from './sapling';
import { scales } from './scales';
import { sign } from './sign';
import { soda } from './soda';
import { train } from './train';
import { ufo } from './ufo';

/** One thing for every map that no other map has. Where they are is up to src/maps/layouts.ts. */
export const LANDMARKS: PieceDef<any>[] = [
  daybreak, scales, sapling, train, balloon, sign,
  soda, crane, gondola, glowcap, invaders, ufo,
];
