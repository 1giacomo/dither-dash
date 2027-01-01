# The game: Infinite

There is one way to play: levels made by the engine, on a random map, for as many levels as you can. The game always opens in it. What the player reads as "Level 7" is called a round in the code and below, because a `Level` is something else there: one map with its pieces.

## The others are away for the moment

Story, Gallery and Multiplayer are not in the menu, not reachable, and not in what the browser loads.

- **Story** is finished as far as it went, and stays in `src/game/story` with its tests (see `story.md`). Nothing in the game imports it. What somebody has reached there stays in the storage, in the field `story`: nobody reads or changes it.
- **Gallery** and **Multiplayer** were never built: see `backlog.md`.

To bring one back: `Mode` in `src/game/modes.ts` says what a way to play has to be able to do, and `Start` (Infinite) and `StoryMode` both do it. `main.ts` then has to hold the one that is on, call `leave()` before another one's `enter()`, and give it keys and buttons first (`key`, `press`). The commit "Only Infinite" took exactly that out.

These rules still hold for everything that is played:

- It works through `GameApi`: it loads levels, listens to `sim`, `status` and `level`, and draws with `overlay` and `underlay`. It never changes the simulation.
- Practice does not count. While the flag is down, `game.restart()` leads back to it instead of the start. Ask `isPractice(game, event)` from `practice.ts` before counting a win or a fall, and then only start again. `game.practising` says whether the run that is going on began at the flag.
- `game.swap(level)` changes the level in the middle of a run: another version of the same map. The player, the clock, and every piece that is still there go on as they were (`src/sim/swap.ts`). It sends no `level` event, because nobody has to begin anew. Until the next restart there is no `way` and no `tape`. A piece that is taken away and comes back before the world moves on is just as it was, and so is the practice flag on it. `landsOn` says whether something new would appear on top of the player.
- What it wants to remember is one field of `Saved` in `storage.ts`.
- Characters come from `roster.ts`: `mine()` for whoever can be picked, `unlock(id)` when somebody new joins. Pieces one may place come from `stock.ts`, which works the same way.

## Infinite

**The title** (`title.ts`) has no menu. On a first visit and after a finished run, characters run through real levels on the keys that prove them. The first key, click or button takes over right there and already counts as a movement. Only a first visit always begins with the first lesson. Esc or Start opens the menu instead. N, or right on the d-pad, begins a new run and asks once. Whoever comes back finds their level, its number, the difficulty and their character asleep at the start.

**Levels that are there at once** (`ready.ts`, `ready.json`): one gentle level for each map, and five lessons (`src/maps/lessons.ts`: walk and run, jump, big steps, drop, wall jump) for somebody who has never been here. The lessons use no words: `signs.ts` hangs up pictures of the keys, or of the buttons of the gamepad in hand. Each carries the keys that beat it. `ready.test.ts` fails when a change to maps, pieces or movement breaks one: `npm run levels` mends those, `npm run levels:new` builds all of them anew.

**A run** (`run.ts`, `rounds.ts`, `flow.ts`): every win is a round, also a lesson. The best round is remembered, and beating it is celebrated once per run. While playing, only a big number in the corner says which level it is (`level-sign.ts`). It rolls over with every win, is golden while this run is the furthest one ever, and steps aside for whoever jumps behind it. When the first level after the lessons comes, it says once that every level can be beaten, and that help and building are only there for fun. `start.ts` is how it begins: opening, coming back, a new run.

**Shuffle** (`hold.ts`, `ahead.ts`): one key, N or right on the d-pad. Neither way is a round, and the difficulty stays.

| Press | Does | When |
|---|---|---|
| short | the same map with new pieces, maybe in another of its shapes | when it is let go |
| held for half a second | another random map | as soon as the time is up. A small sign over the player fills until then |

- Both are there at once: `Ahead` keeps two shuffled levels and two other maps ready, built one at a time in the worker for things that can wait. Whoever is faster than that sees the sign until the level is there, and plays on meanwhile. Pressing again does not start over.
- They are built a bit harder than now (`LATER`), because they are mostly needed after a win or two, and anew once the difficulty has moved away.
- The next map of a run comes from there, too. It is never the one that was just left.
- In a lesson, both ways end the lessons.

**Help** (`help.ts`) comes only to whoever wants it. After four falls, and after every three more, it is offered over the player's head for five seconds. The level stays as it is, and as hard as it is.

- H, or left on the d-pad, takes it: something to stand on, or less that hurts, or now and then a power-up. It was worked out before it is offered, so it is there at once, right in the level, and the run goes on (`game.swap`). It never begins the level anew: where it would land on the player, it waits until they have stepped aside.
- Held for half a second, the same key is a no: nobody mentions it until help is due again. The same small sign fills as for shuffling.
- Doing nothing is a no as well. The key works as long as the level stays. When help is offered again, it fits the newest falls.
- Whoever has taken some can press again for more, also before it is offered again.
- Not while practicing from a flag of one's own. In lessons it is the same.

**How one learns about the practice flag** (`stumbles.ts`): the first time somebody falls three times behind the same place, four tiles around where they stood last, they find it there. That happens once, and never to somebody who has put one down themself (`flag` in `storage.ts`).

- It stands at the last safe place they stood on, six tiles or more from the start, and only if there is a way on to the goal from that very moment. The solver looks for one in the worker, along the keys of that run (`src/generator/onward.ts`). No way, no flag.
- They begin there until they have made it once. That does not count. Then the flag is gone, and the next try begins at the start and counts.
- C at the flag is a no: back to the start. As long as they stand there, the key is shown over them.
- Once the flag is gone, they are told at the start that the key puts one down wherever they stand. Whoever runs off at once is told again at the next start, until it was there for three seconds in all, or they have put one down.
- It is not their flag (`game.given`), so their falls still count, and help is offered as ever. Taking help does not take the flag away.
- Not in lessons, nor on a level from debug mode.

**Changing the level** (`src/build`) goes on in the middle of a run. Everything stands still, and a panel comes up from the bottom. B, Tab or Esc closes it, and the run goes on from there with the first movement (`game.swap`).

1. **First the engine's ideas** (`ideas.ts`): up to three, worked out right then for where the player falls. The engine may use any piece. What is new or gone is shown in the level itself. Taking one makes the run a bit easier (`IDEA` in `flow.ts`).
2. **Then "Build it yourself"** (`hand.ts`), with the pieces one has won (`stock.mine()`): the last card, up, or a click into the level leads there. One can throw away any piece but the machine of the map. Only pieces one has can be moved.

| | Gamepad | Keyboard | Mouse |
|---|---|---|---|
| Move the piece | left stick, or D-pad tile by tile | WASD, arrows | move |
| Another piece | LB RB, or LT RT | Q E | wheel, or a click on it |
| Place it, or pick one up | A | Space, Enter | click, drag |
| Delete | X | X, Backspace | right click |
| Turn | right stick to a side | R | |
| Undo | Y | Z | |
| Done | B | Tab, Esc | |
| Among the ideas | stick or D-pad: which one, A: take it, up: build it yourself | the same with arrows and Enter | point, click |

- **Hints stand only on the block** (`commands` in `draw.ts`), where the eyes are: move and delete at a piece that is there, turn at one that can. Moving and placing explain themselves. The panel says nothing about buttons; "Controls" in the menu shows all of them.
- **What is not placed yet looks provisional** (`draft.ts`): every second pixel is missing, a band of light runs over it, and gold and dark stripes run around it. Red with a cross means it doesn't fit there.
- A changed level counts like any other: a win is a round, and the engine goes on with what is there. How it can be beaten is worked out meanwhile. Whoever wins first has proven it.
- **For the very first time**, when the first piece has just come (`toTry` in `flow.ts`): at the start of the next level the key for building stands over the player, and that it is only for fun. It opens without ideas: the new piece is in the hand already, in a free place on the way to the flag (`offer` in `hand.ts`), and only the two keys that matter are shown, place it and go on. Nobody has to: whoever walks on hears no more of it.
- Not in lessons, not after a win, and not while another level is on its way. After a fall, the level begins again first.
- The debug mode is something else (`src/editor`, in the menu): it can do everything, and its levels don't count.

**Now and then**

| What | When | File |
|---|---|---|
| Broken level: the colours of another world, until it is beaten | from round 4, one level in thirty | `twist.ts` |
| Lights out: only the player, what hurts, power-ups and the flag give light | from round 8, one in ten of the levels that come back harder. Help turns the light on again | `twist.ts`, `dark.ts` |

All of this is only drawn, or picks between levels the engine has proven. The simulation knows nothing about it.

**Marks** are counted in `prizes.ts`: `broken`, and `stubborn` for a win after help was offered and none was taken. `onPrize` tells whoever wants to hand something out for it.

## Keys

| Key | Gamepad | Does |
|---|---|---|
| A D, arrows, Space, Shift, S | stick, A, X or RT, stick down | move, jump, rush, drop |
| R | Y | this level from the start, at once |
| N, short | D-pad right, short | shuffle: the same map with new pieces. On the title: a new run, asks once |
| N, held | D-pad right, held | another random map |
| H, short | D-pad left, short | yes: take the help that is offered |
| H, held | D-pad left, held | no: the offer goes away until help is due again |
| Esc | Start | menu |
| Tab | D-pad up | change the level, and go on from here. See below |
| F | right stick up | dance. An easter egg, like the gestures: the menu does not show it |
| G | right stick, any other way | a small gesture, another one each time |
| C | D-pad down | practice flag: put it down, move it, or take it away when standing at it |
| Enter, when somebody or something was won | A | play as whoever has just joined, or go on with a new piece |
| Esc, when somebody or something was won | B or Start | go on |
| M | | sound off (kept free for the sounds) |
| Q E or ← →, in the menu | LT RT, or left and right | character before, character after. In "Controls": Run or Build |
| arrows, in the collection | stick or d-pad | choose |
| Enter, in the collection | A | play as the chosen character |
| Q E, in the collection | LT RT | characters, pieces |

The right thumb does everything while playing: jump, rush, and from the start again. The d-pad moves nobody: up is for building, right shuffles, and left says yes to help, or no when it is held. Down is the practice flag.

**Hints** (`hints.ts`) are one key at a time, over the player's head, and only in the moment when it is of use. Nothing explains all the keys while somebody plays: that is what "Controls" in the menu is for.

| Hint | When | How long |
|---|---|---|
| Help | it has just been offered | five seconds |
| For real, from the start | they are at the flag the game has put down | as long as they stand there |
| Practice flag, wherever you stand | that flag is gone | near the start, three seconds in all |
| Build, with your Platform | the very first piece has come, and nobody has built with it | near the start of that one level |
| Restart, stuck? | somebody is stuck (`stuck.ts`): alive, but for eight seconds of trying they got nowhere new, and not right next to the start | until they get somewhere, or start again. Never in a lesson |

## Collecting

Two things are collected in Infinite, and both are remembered for good: characters and pieces.

| | Characters | Pieces |
|---|---|---|
| At the start | six | the trampoline and the single block |
| To get | 63, one by one | 32, one by one |
| How | somebody sleeps in a level: carry them to the flag | get to the level at which it comes |
| Who has what | `roster.ts` | `stock.ts` |
| When | how rare: `STRANGERS` in `src/characters/index.ts` | which level: `PIECE_LEVELS` in `stock.ts` |
| What belongs together | `COLLECTIONS` in `src/characters/collections.ts`: 17 groups | `PIECE_SETS` in `stock.ts`: 7 groups |

A new character has to go into one collection, a new piece into `PIECE_LEVELS` and one set. The tests say so when one is missing. Both need a sentence in `src/game/collection/about.ts`, and a new collection a wall in `house.ts`. Collections have 3 to 6 members: an animal together with its odd versions, or whatever belongs in the same place.

### Looking at them

"Collection" in the menu shows both, as `docs/design-system.md` describes. Of the characters, only collections one has somebody of are there. Of the pieces it shows all, and the level at which each one comes. It opens at whatever came since the last time, or else where one left it: at the pieces, or at whoever one plays as. Pieces are only to look at. Esc or B leads back to the menu, Start straight on with the game.

### The moment somebody or something is won

The level enjoys the win for 0.9 seconds: whoever joins dances next to the flag, and a piece bursts into gold. Then the game stands still, and they are there as big as the window allows, with their collection below. `src/game/collection/moment.ts` has all of it, and `AT` in there says what comes when.

- Two buttons for a character: play as them, or go on. One for a piece: go on. They come after 1.4 seconds, and no press counts before that, because whoever has just won may still be jumping. After 9 seconds the run goes on by itself.
- The next level is built and arrives behind it meanwhile. The clock of the round stands still.
- A character and a piece with the same win come one after the other.
- When something else has begun before the 0.9 seconds are over, it comes at once, and never in the middle of a run.
- Flow tells about a piece (`onPiece`), the encounters about a character (`onJoin`). `main.ts` passes both on.

### Meeting somebody new

Now and then somebody sleeps in the level. Touch them, and they ride on your back to the flag, where they wake up and stay. A fall only puts them back. Whoever wins the level without them has missed them.

- **How often** is all in `OFTEN` in `src/game/encounters/often.ts`: how early the first one comes, how many rounds lie between them (about 8), how rare each character is.
- **When on a map**: rather late, when the level has become interesting. `chances` says how likely whoever is due really comes in the first round of a map, in the second and so on. The rounds they waited are taken off the next wait, so they are as many as before, only later.
- **When the level changes** in the middle of a run, because of some help or because somebody builds, they stay. After `game.swap` nobody has to tell them: they look at `game.level` themselves. When something stands in their place now, they climb on top of it at once (`onTop` in `solid.ts`), and move to another place as soon as one is proven.
- Only one of them at a time, and nobody is ever needed to win. Whoever was missed often comes again, and sooner.
- They live **outside the simulation**: `Encounters` watches the `tick`, `status` and `level` events of the game and only draws. A level plays out the same way with and without them. Being carried weighs nothing.
- Places for the sleeper are proven (`findPlace` in `src/generator/places.ts`): the solver gets there without a power-up, and from there to the flag. Where there is no such place, the next round gets a chance.
- `visitors` in `main.ts` switches it on (`encounters.on`) while a run goes on: not behind the title, and not in a lesson.

### Getting pieces

Each piece belongs to one level, from 10 to 1000 (`PIECE_LEVELS`): every 10 levels at first, then every 25, every 40, and the last three at 900, 950 and 1000. What helps most comes last. Whoever wins their way to such a level for the first time gets the piece with that win.

- What counts is the best level of all runs, so nobody gets a piece twice or loses one with a new run.
- Lessons count as levels, practice and debug mode don't.
- Whoever comes back with a best level from before gets everything up to it at once, without the big moment (`Start`). Pieces that were won in the old way, four rounds without falling, stay.

`stock.ts` is for whoever lets the player place pieces: `stock.mine()` are the types one may place, `stock.has(type)`, `stock.reach(level)` gives what belongs to a level, and `stock.onChange(listener)`.

**To try things** in the browser console: `meet()`, `meet('bug')`, `everybody()`, `nobody()`, `flow.tryPiece('gadget.fan')`, `stock.unlock('gadget.fan')`, `stock.everything()`, `stock.nothing()`.
