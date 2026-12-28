import type { PieceDef } from '../../core/types';
import { blackhole } from './blackhole';
import { booster } from './booster';
import { conveyor } from './conveyor';
import { fan } from './fan';
import { feather } from './feather';
import { ice } from './ice';
import { portal } from './portal';
import { refresher } from './refresher';
import { sticky } from './sticky';
import { trampoline } from './trampoline';

/** Pieces that change how the player moves. One file each. */
export const GADGETS: PieceDef<any>[] = [trampoline, conveyor, ice, sticky, booster, fan, feather, refresher, portal, blackhole];
