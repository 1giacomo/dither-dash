# Power-ups

Things that lie in a level. Touch one to pick it up, and it changes what you can do for a moment.

## How they work here

- **One at a time.** A new one replaces the old one. You always know what you have.
- **No new keys.** What has to be used is used with jump, pressed again in mid-air (hold it for the glider). The ground, a wall and the air-jump gadget come first, also when jump is pressed a little before touching them. So jumps and wall jumps stay exactly what they are with empty hands, and never waste anything.
- **The jetpack needs no second press.** Jump and keep holding: the jump is the one you know, and when it gets slower than the jetpack (after 0.2 s), the jetpack takes over at that very speed. Let go before, and it was a short hop that burned nothing. The same after a jump off a wall. A leap from wall to wall is finished first. Pressing again in mid-air works too, and whoever picks one up in mid-air with jump held flies at once.
- **They only add.** Whoever never uses theirs moves exactly as if they had none. A test compares both, tick by tick.
- **You see it on the character.** A pack, wings, a bubble or a trail, worked out from the character's own drawing, so it fits all of them.
- **What is left is above the head:** a small bar, or a dot for each use. It blinks orange when it is about to end.
- **In generated levels they are always a bonus, never needed.** Before one is placed, the generator proves that the level can be beaten without it, that the same runs still win with it lying there, and that somebody can pick it up and still win.
- **Some levels have a shortcut of ice.** Freeze a saw, a spiked ball or a laser at the right moment, and it is the step that was missing. See `engine.md`.
- **They stay.** A power-up is there for five rounds or more, in the same place or close by, and the level grows around it. It goes earlier only when a way could not be closed otherwise. See `engine.md`.
- **In debug mode you may build levels that need one.** The solver finds such a way too, and says that it needs a power-up. It never counts on a shield. Harder and Easier leave such a level as it is, and never take away a power-up that you placed.

## The nine

| Power-up | What it does | Where the idea comes from |
|---|---|---|
| Jetpack | Jump and keep holding to climb. 1.6 s of fuel. Goes over the top of the screen, as jumps do. | Ultimate Chicken Horse, Spelunky |
| Glider | Hold jump to fall slowly. 1.5 s. | Cape and leaf in Super Mario, the cape in Spelunky |
| Double jump | Two more jumps in the air. | Ogmo in Super Meat Boy, multi jump in Ultimate Chicken Horse |
| Dash | Three dashes of about 3 tiles, straight ahead. | Celeste |
| Blink | Twice 4 tiles ahead at once, through walls and hazards. Shows where you will end up, and never puts you into something solid or deadly. | Teleporter in Spelunky, Meat Ninja in Super Meat Boy |
| Invincible | 1 second in which hazards do nothing. | Super Star in Super Mario |
| Shield | Takes one hit, then gives you 0.9 s to get away. | Common in the genre |
| Freeze | Everything but you stands still for 3 s, and what kills turns into a block of ice: stand on a saw, run along a laser, jump off the side of a spiked ball. A laser that is off stays off. Then 0.9 s to get away. | Slow time in Ultimate Chicken Horse, taken further |
| Slow motion | Everything runs at half speed for 4 s, you too. More time to think. | The Slowatch in Ultimate Chicken Horse |

The void still kills you, whatever you have.

## Ice

- **It is as big as it looks.** The hit-box of what kills is a little smaller than the picture, to be fair. The block of ice is 2 px bigger on each side, so your feet are where you see the edge. A piece may say something else with `ice` in its collider: `src/pieces/powers/ice.ts`.
- **It makes room.** Whoever is inside a block when everything freezes is not pushed, squashed or moved: the ice is cut off right beside them, on the side that takes least, and grows back when they leave.
- **You see it.** What is frozen shows in the block, in the colors of ice, with the same bright edge on top as everything one can stand on. For the last 0.75 s the ice flickers, gets thin, and red shines through.
- **When it thaws, you have 0.9 s**, also when you are still standing on it: then you fall through. The same when another power-up replaces the freeze.

## What makes them fun

- **They change how you get there, not only whether you survive.** Half of them are for travelling, and open shortcuts through the same level.
- **A small detour makes them a choice.** The generator puts most of them a little off the way. What lasts only a moment lies right before the danger instead.
- **Clear beats clever.** The makers of [Lovers in a Dangerous Spacetime](https://gamedeveloper.com/design/game-design-deep-dive-power-ups-in-i-lovers-in-a-dangerous-spacetime-i-) dropped random upgrades that wore off by themselves, because players didn't notice or didn't like them. So: an icon you know before you touch it, the name when you get it, and how to use it the first two times.
- **You see the end coming.** Super Mario's star flashes and its music hurries at the end. Here the bar blinks and the shine starts to flicker.

## Left out, and why

| Idea | Why not |
|---|---|
| Getting tiny | You already fit through every gap that is one tile high. |
| Magnet boots, climbing gloves | Everybody can already jump up any wall. |
| Higher jumps, running faster | They change normal movement, so picking one up could spoil a jump you know. Trampolines and boosters do this in one place. |
| Flying freely for a few seconds, like Celeste's feather | Makes a level on one screen trivial. The jetpack is the short version. |
| Coin magnet | There are no coins. |
| Save point | Was in the game, and did not make sense on one short screen. Out for now. Levels that still have one load without it. |
| Weapons, hammers, breaking blocks | There is nobody to fight, and breaking blocks takes the level apart. |
| Grappling hook | Needs aiming, so more keys. |
| Balloon that carries you up | Takes the controls away. |

## Read about

[Ultimate Chicken Horse changelog](https://www.cleverendeavourgames.com/changelog) (jetpack) and [Chimply update](https://www.cleverendeavourgames.com/chimply-press-release) (Slowatch),
Super Mario's [Super Star](https://www.mariowiki.com/Super_Star) and [list of power-ups](https://www.mariowiki.com/List_of_power-ups),
[characters of Super Meat Boy](https://supermeatboy.fandom.com/wiki/Unlockable_Characters), and Lovers in a Dangerous Spacetime (above).
The wikis of Spelunky, Celeste and Super Meat Boy, and the Chimply page, were only read as search summaries, not in full.

## Adding one

1. Number, name and amount in `src/pieces/powers/kinds.ts`, a 10×10 picture in `icons.ts`.
2. What it does in `act.ts`: before the player moves (`usePower`), or when a hazard touches them (`takeHit`).
3. How it looks on the character in `aura.ts`.
4. When the generator should offer it, in `src/generator/powers.ts`.

The debug mode, `/design.html` and the tests pick it up from the list.
