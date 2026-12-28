import type { Creature } from '../creature';
import { bug } from './bug';
import { clip } from './clip';
import { crash } from './crash';
import { doze } from './doze';
import { echo } from './echo';
import { fib } from './fib';
import { jitter } from './jitter';
import { lag } from './lag';
import { nil } from './nil';

/** Candidates for the three characters. The ones that are not chosen will be deleted. */
export const ANIMALS: readonly Creature[] = [fib, doze, lag, jitter, nil, echo, clip, bug, crash];
