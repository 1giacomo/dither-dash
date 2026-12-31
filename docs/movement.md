# How movement should feel

What we learned from other games, and what we do with it. The numbers in use are in `src/motion/tuning.ts`.

**The one rule: the last thing you pressed happens now.** Holding right and then pressing left turns at once, without letting go first. Letting go of left returns to right.

A gamepad follows the same rule. The stick counts from 40 % of the way and until it is back at 28 %, so it neither flickers nor turns the player around when it springs back. Down has to be meant: running with the stick a bit low does not drop you through a platform. The numbers are in `src/motion/gamepad.ts`.

## What good platformers do

| Technique | Why it feels good |
|---|---|
| The newest key wins | Fingers overlap when changing direction. Cancelling both keys feels like a stall. |
| Extra acceleration against the current speed | Turning has to cross zero speed. Without a push that moment feels slow. |
| Short stops | Half a second to stop from full speed is far too long. |
| Speed above the maximum fades slowly | A boost feels earned instead of being cut off. |
| Hold for a higher jump, let go to cut it | One button, many jumps. |
| Lighter gravity at the top of a jump | Time to aim the landing. |
| Late and early jumps count | A jump just after an edge, or just before landing, does what you meant. |
| Clipped corners are forgiven | You slide around a corner you missed by a few pixels. |
| Platforms pass on their speed | Also for a moment after they stop. |
| Wall jumps from a few pixels away | You don't have to touch the wall perfectly. |
| Input beats animation | Control is never locked while something plays. |

## Celeste in numbers

Its screen is 320 × 180 px. Ours was 512 × 288 when the jumps were tuned, so 1.6 × was the same share of the screen.
It has grown to 768 × 384 since. The jumps stayed the same: there is more room, not a faster player.

| | Celeste |
|---|---|
| Top speed | 90 px/s, reached in 0.09 s |
| Full speed one way to the other | 0.18 s |
| Control in the air | 0.65 of the ground |
| Late jump allowed | 0.1 s |
| Corner forgiveness | 4 px |
| Wall jump | From 3 px away, at 1.44 × running speed |
| Wall slide | Starts at 20 px/s, reaches normal falling after 1.2 s |

## Wall jump, in the style of Ultimate Chicken Horse

Press towards a wall to slide down slowly. Jump near a wall to leap up and away. Bounce between two walls, or climb a single one by steering back to it.

Its community wiki describes sprinting right after leaving a wall, fitting through one-tile gaps from below, and a spring next to a wall boosting the jump. Climbing a single wall is our own understanding: the guides that describe it could not be opened.

## Sources

- [Celeste's published player code](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs), numbers only
- [Celeste & Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html), by its designer
- [How to avoid limpness and rigidity](https://gamedeveloper.com/design/platformer-controls-how-to-avoid-limpness-and-rigidity-feelings)
- [Ultimate Chicken Horse wiki](https://ultimate-chicken-horse.fandom.com/wiki/File:Black_Hole_Jump.gif), from a search summary
