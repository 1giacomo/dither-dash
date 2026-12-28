import type { Creature } from '../creature';
import { alpha } from './alpha';
import { buffer } from './buffer';
import { bug } from './bug';
import { clip } from './clip';
import { crash } from './crash';
import { doze } from './doze';
import { drift } from './drift';
import { echo } from './echo';
import { fib } from './fib';
import { heap } from './heap';
import { jitter } from './jitter';
import { lag } from './lag';
import { leak } from './leak';
import { lint } from './lint';
import { nil } from './nil';
import { spike } from './spike';
import { stack } from './stack';

/** Candidates. The user may keep more than three, so that some can be unlocked later. */
export const ANIMALS: readonly Creature[] = [fib, doze, lag, jitter, nil, echo, clip, bug, crash, buffer, stack, drift, spike, alpha, lint, heap, leak];
