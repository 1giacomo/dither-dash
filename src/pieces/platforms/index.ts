import type { PieceDef } from '../../core/types';
import { blink } from './blink';
import { single, steps, wall } from './blocks';
import { crate } from './crate';
import { crumble } from './crumble';
import { falling } from './falling';
import { flip } from './flip';
import { lift } from './lift';
import { moving } from './moving';
import { plain } from './plain';
import { ceiling, fence } from './sky';
import { spinner } from './spinner';
import { swap } from './swap';
import { swing } from './swing';
import { wheel } from './wheel';

/** Everything you can stand on. */
export const PLATFORMS: PieceDef<any>[] = [
  plain, single, wall, steps,
  crate, crumble, falling,
  moving, lift, swing, wheel, spinner,
  flip, blink, swap,
  fence, ceiling,
];
