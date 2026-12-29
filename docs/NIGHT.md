# Night shift: the main game

Plan of 28 December 2026. The night shift becomes the heart of Velocity: it can go on without end, there is always something worth saving for, and every run leaves something behind.

## 1. Without end

- Rounds never stop. After the boss of a shift the helicopter comes: **leave** and keep the full reward, or **stay** for the next shift with better pay (+15 % points for every shift). Jobs repeat with harder versions and in a new order.
- Health of the horde grows by about 7 % per round for good. Number and speed stay capped (`TOP_SPEED`): late rounds are harder because of health, elites, rules and bosses, never because the horde outruns a player.
- What players buy keeps pace: overclocking and training have no highest level. Whoever spends well stands a fair chance at round 50, and nothing breaks at round 500 (numbers, health bars, sound, network).
- **Elites** from round 8, more with every round, one trait each, two from round 25: *armoured* (helmet or plates take shots first), *burning* (leaves fire), *frozen* (slows), *split* (two small ones), *warden* (shields those around it), *healer*. Readable from afar by outline colour and shape.
- **Rules of a round** (mutators) stack: one from round 3, two from 20, three from 40. More kinds than today.
- **Bosses** every fifth round, four kinds that take turns, from round 25 with a trait, from 30 two at once.
- **New zombies:** *screamer* (calls others, weak), *shield bearer* (front is covered, go around or slide), *leaper* (one long, announced jump).

## 2. The market

- `B` opens it. During the break it is open everywhere; during a round only within four metres of a machine. The game goes on behind it.
- The break lasts 25 seconds. Whoever is done presses `N`; when everybody has, the round starts.
- Six shelves, data in `src/modes/goods.ts`: guns (all 22, by choice), ammunition (overclocking without end, fire, frost, shock and blast rounds), perks (14 with levels, as many as you can pay), training (small steps without end), gear (self-revive, armour, mines, scorestreaks for points), base (gates, electric barricades, menders, sentries).
- The machines on the map stay and are the same goods with a short way.
- **Contracts:** one extra job per round, by chance, with a prize: heads only, no damage taken, kills in the air, kills while sliding, one zone, fast finish.

### Wonder guns

Five guns that only the box hands out, never the market or a class. Each one changes how you move and fight, not only how much you hit.

| Gun | What it does |
|---|---|
| **Undertow** | Throws a heavy marble. Where it stops, a whirl pulls everybody near into the middle for four seconds and crushes them. You can jump through it and are thrown on faster. |
| **Tramline** | The first shot sets one end, the second the other: a live wire hangs between them for twelve seconds. Whoever crosses it burns out. You can ride along it at full speed. |
| **First Frost** | A cold beam. Zombies turn to glass one after the other. Sliding or running through them shatters them, and the splinters hit those behind. |
| **Pinball** | One steel ball that jumps from zombie to zombie and grows stronger with every hit. Catch it when it comes back and the shot was free. |
| **Encore** | A ghost of you repeats your last five seconds: same way, same shots. Move well, and you fight at your own side. |

- **From the box only:** about 4 % per roll from round 5, a little more with every roll without one and with the lucky charm. One of each kind per run, so in a room everybody carries a different one. The box announces it with its own light, sound and a longer roll.
- **Stronger than every normal gun, always:** in every round a wonder gun clears a crowd faster than the best normal gun at the same overclocking, and it hits bosses harder too. A test holds this for rounds 5, 30, 100 and 500. Only the luck of the box and the few rounds stand against it.
- **Good in round 10 and in round 200:** damage counts as a share of the health of a zombie, with a cap for bosses. Few rounds, a dear refill, and overclocking makes the effect larger instead of only stronger.
- **Own design:** own shape, material, sound, reload, inspect and trace of light for each, larger than a normal gun, no paint from the skins. They work alone, for the host and for guests. Bots never carry them.

- **Falling:** going down costs one level of every perk and the armour, unless a self-revive was there. Whoever dies for good comes back with the next round: training and special rounds stay, guns come back with half of their tiers, perks with half of the levels that were left (both rounded up). Armour, self-revives and scorestreaks are gone.
- **A new gun** starts with half the tiers of the one it replaces, or with its own if it had more of them before.

### Belfry, the map with the bows

A map of our own for the night shift: a white mountain keep around a bell tower, loud colour crimson. Name, floor plan, figures, bows and jobs are ours; what we take from the best maps of the genre is only what makes them work: rings to run in, a gun one earns instead of buying, and a choice of upgrades that everybody in a room makes differently.

- **Floor plan:** one large ring (gate, stables, wall walk, chapel, garden terrace) around the tower, three short cuts through it, two floors everywhere. Every room has at least two ways out. Updraughts in the tower lift whoever jumps in, slides run from the wall walk into the yard. Easy to read in round 1, room for a horde in round 100.
- **Three stone owls** sit on the chapel, the stables and the terrace. Whoever dies in the circle under one is swallowed whole. After eight an owl is full, turns its head to the next and coughs up a pellet with a piece of the bow: grip, limbs, string. Eyes and circle show how full it is. With all three the bow **Hush** can be strung at the foot of the tower, one for every player.
- **Hush** has no magazine and no noise: draw longer and it flies further and goes through more of them. A quiver refills with kills. It moves as fast as the knife.
- **Four bells** hang in the tower, each turns Hush into another bow. One of each kind per run, so a room of four has all of them:

| Bow | What it does | What it asks for |
|---|---|---|
| **Chime** | The arrow sticks and rings five times. Every ring hits all around, louder the more of them stand there. | Hit four small bells on the roofs within one run round the ring, then ten kills while the big bell swings |
| **Gale** | A gust lifts everybody at the target, and you too. Whoever is up there takes double, you glide. | Light five vanes from the air, without touching the floor between two of them |
| **Bramble** | Thorns tie up to eight together. What one of them suffers, all suffer. | Carry a seed over three planters, it only grows while kills happen beside it |
| **Tide** | A wave runs over the floor and takes them along. Jump on and it carries you at full speed. | Open three sluices in order, then ride the water down to the yard before it has run off |

- **The big bell** in the tower: for points, once every two rounds, everything on the map stands still for four seconds.
- The bows are as strong as the wonder guns, held by the same test, and never come out of the box. They work alone, for the host and for guests, are kept with a saved run, and bots never carry them.
- On this map the first shift asks for the owls instead of the fuses. In other modes the owls are only stone, and the map plays like the others.

## 3. What stays after a run

- **Scrap** for every round, boss, contract and shift, paid when the run ends however it ends.
- **Workshop** in the menu: start with more points, a perk, a better gun tier, cheaper goods, longer breaks, a second contract, more luck. Every branch has levels that grow dearer, the last branch never ends.
- **Going on later:** a run alone is saved at the start of every round. The menu offers "Continue round 27".
- Records per map: best round, best shift, most points. Nothing is sent anywhere.

## 4. First in the menu

- Night shift is the first mode and the default for new players, with its own start card: continue, new run, workshop, records.
- Result screen of its own: round, shifts, scrap, what you built, best contract.

## 5. Smooth movement

- Enemies and team mates move evenly in every mode: drawn between two steps of the simulation like the camera, on every screen and with uneven frame times.
- Figures turn, start, stop and change their stance without snapping, near and far, and their legs match the ground speed.
- Remote players stay even when the line is not. The own view gets no delay from any of this.

## 6. 144 pictures a second

- On a gaming PC with a 144 Hz screen the game holds at least 144 fps in every mode and on every map, with a full horde, elites and two bosses.
- That leaves 6.9 ms per picture. Goal for the processor on an M4: 4 ms in the median and 6 ms in the slowest hundredth, measured without the limit of the screen.
- The resolution follows the rate of the screen, not a fixed 60. Laptops use their fast graphics card.
- 60 fps on an M4 at double density stay as they are.

## 7. Who does what

| Part | Files |
|---|---|
| Rules, market, contracts, saves | `src/modes/night.ts`, `src/modes/goods.ts`, `src/sim/Match.ts`, `src/sim/Combat.ts`, `src/weapons/WeaponSystem.ts`, `src/player/PlayerController.ts`, `src/net` |
| Zombies, elites, bosses | `src/sim/Horde.ts`, `src/view/people`, `src/view/Fighter.ts`, `src/view/NightView.ts`, `src/audio` |
| Smooth movement | `src/core/Play.ts`, `src/view/Cast.ts`, `src/view/Fighter.ts`, `src/net/Session.ts` |
| Market, display, menu, workshop | `src/ui`, `src/core/NightDesk.ts`, `src/core/App.ts`, `src/core/Storage.ts`, `src/core/Progression.ts`, `src/i18n` |

## Fixed

Bots and zombies do not get faster or stronger in the first rounds. Aiming stays as fast as it is. Nightjar stays very strong. Everything is made here: no foreign names, models or sounds. No server, no running costs.
