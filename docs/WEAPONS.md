# The new arsenal

25 guns in 7 categories, three of them the bonus series. Every one gets a new model, its own moves, its own sound and its own set of skins. Nothing is copied: shapes, names, maker marks and paintings are drawn here.

## What stays

- Aiming is extremely fast with every gun, the numbers stay where they are.
- The Nightjar stays far too strong on purpose, silent, one hit to the head.
- Time to kill stays in the band `npm run ttk` prints today. Bots do not get stronger.

## Design

Three makers, so that a gun is recognised by its outline alone:

- **Halden**: white composite shells over graphite, cut corners, one loud stripe. The city's own brand.
- **Orsa**: blued steel, stamped covers, oiled wood. Old designs that refuse to die.
- **Nox**: matt black, round and quiet, no visible screws.

Rules for each model: one big readable shape first, then three levels of detail (shell, parts, pins and lettering). The top edge is one calm line. Moving parts move: bolt, slide, hammer, cover, cylinder, magazine with visible rounds. Left and right are the same apart from port and handle.

## The guns

| New | Replaces | Maker | Category | Role | Shape to recognise |
| --- | --- | --- | --- | --- | --- |
| HA-4 Argon | kestrel | Halden | Rifle | all-rounder, 780 rpm | long slim handguard, skeleton stock, straight top line |
| OK-7 Karst | hammer | Orsa | Rifle | slow and hard, 570 rpm | wood, curved steel magazine, gas tube, slanted muzzle |
| HB-3 Trident | triton | Halden | Rifle | bursts of three | bullpup, tall carry bridge, magazine behind the grip |
| NX-9 Hush | lynx | Nox | Rifle | quick and silent, up close | fat round suppressor as handguard, short stock |
| HS-5 Dart | wasp | Halden | Submachine gun | runs and guns, 940 rpm | magazine in the grip, folding front grip |
| NS-45 Thud | vesper | Nox | Submachine gun | calm, .45 | square body, straight clear magazine, wire stock |
| NS-50 Reel | sable | Nox | Submachine gun | steady at range | see-through magazine lying on top, thumbhole body |
| OS-2 Zip | swift | Orsa | Submachine gun | 1120 rpm, tiny | short box, long stick magazine, strap in front |
| OP-12 Gavel | breaker | Orsa | Shotgun | pump, wood | long tube, ribbed wooden pump, shells on the side |
| HX-20 Racket | rook | Halden | Shotgun | automatic, drum | drum magazine, vented barrel shroud |
| OM-8 Bison | mule | Orsa | Machine gun | belt, heavy hits | belt box, carry handle, ribbed barrel |
| HM-9 Torrent | anvil | Halden | Machine gun | 820 rpm, 100 rounds | twin drum, wide shroud, front handle |
| OD-7 Meridian | pike | Orsa | Marksman rifle | two shots | long wood stock with thumbhole, slim barrel |
| HD-6 Tally | heron | Halden | Marksman rifle | fast follow-ups | white bridge, short straight magazine |
| HL-50 Monarch | condor | Halden | Sniper rifle | one shot | huge thumbhole stock, fluted barrel, big brake |
| OL-3 Sparrow | lance | Orsa | Sniper rifle | light, mobile | thin barrel, skeleton stock, small magazine |
| HP-18 Pip | finch | Halden | Pistol | starter | clean square slide, white frame |
| OR-6 Baron | raven | Orsa | Pistol | hand cannon | heavy revolver, vented rib, wood grip |
| NP-20 Stitch | fang | Nox | Pistol | automatic | comp in front, long magazine |
| HP-3 Trey | jay | Halden | Pistol | bursts of three | tall slide with windows, folding foregrip |
| OB-2 Stump | stub | Orsa | Pistol | two barrels | sawn-off, wood, exposed hammers |
| N-1 Nightjar | nightjar | Nox | Pistol | silent, made for fun | slim slide, long square suppressor |

### Bonus series

Three designs of our own, dark service guns of a later decade, model numbers with `VX`. Heavy shells over an open frame, one small loud mark each. They live in `src/view/guns/bonus.ts`, their paintings in `src/view/BonusSkins.ts`, and stand in a dark block on top of the list in the class editor (`bonus` in `WeaponDefs.ts`). The market and the box of the night shift have them too, bots do not pick them.

| Name | Category | Role | Values | Signature |
| --- | --- | --- | --- | --- |
| VX-7 Flurry | Submachine gun | wins a room, empty at once | 1040 rpm, 25 damage, 44 rounds, full damage to 8 m, climbs hard | pale shell that runs on into the stock, tall eight-sided block around the barrel, rail on a bridge of its own, frame from the foot of the grip to the shoulder |
| VX-1 Lumen | Submachine gun | stays on target | 1380 rpm, 16 damage, 48 rounds, 13 m, calm | high carrying bridge, big guard that slants forward, thick barrel behind clasps with two mint lines that light up while firing, strut between stock and grip |
| VX-3 Quill | Sniper rifle | quick, one hit to the body up to 45 m | 60 rpm, 100 damage, 4 rounds | ribs that wind around the thick barrel, square brake, two folded metal legs, stock that slides on two rods |

The light is in `src/view/Cell.ts`: two unlit materials, no lamp and no extra pass. Guns with `light` in their definition throw no empty cases.

## Moves

Each reload kind (`mag`, `bullpup`, `belt`, `pump`, `cylinder`, `break`, `pistol`, `bolt`) is kept and gets its own second half: Karst knocks the old magazine out with the new one, the Reel takes its magazine off the top, the Baron drops all six at once, the Monarch works the bolt after every shot. Each gun gets its own short look when drawn and when inspected.

## Sound

One recipe per gun in `src/audio/guns.ts`: crack, body, mechanics, tail. The three makers differ in the mechanics: Halden clicks dry, Orsa clanks, Nox thuds. Both suppressed guns stay quiet for enemies too.

## Skins (done)

Freely selectable like the knives, with a picture, without unlocking. The paint after kills goes away. Six for each gun: the plain one and five of its own, painted in code for the outline of that gun. Moods taken from what people love most, drawn anew: hand-painted beasts, comic panels, neon city, gold with ornaments, red laminate, asphalt with bright lines, cold printed waves, fade.

Behind the five of its own every gun and every knife has the same eight, the series. All of them are free to pick:

| Id | German / English | What it does |
| --- | --- | --- |
| `route` | Nachtlinie / Night Route | Engraved lines of a night network, light runs along them |
| `melt` | Schmelzfluss / Slow Melt | Bright metal over carbon that slowly flows |
| `pulse` | Startschuss / Starting Gun | White ceramic, arrows, every shot sends a wave to the muzzle |
| `pearl` | Launenhaft / Fickle | Cut facets, the colour depends on where you look from |
| `dust` | Nachtflug / Night Flight | Star dust in two depths, long flights in gold |
| `cells` | Heiße Hand / Hot Hand | Glass cells light up with hits in a row |
| `heat` | Titanglut / Heat Soak | Turned titanium in heat colours, does not move |
| `bank` | Steilkurve / Banked Turn | Lacquered lanes with gold edges, does not move |

- **Painting:** `src/view/SeriesArt.ts` draws three sheets: colours, matter (metal, roughness, height) and life (where it lives, a number for each line or cell). They share one texture. The own skins of a gun get their matter from their colours (`MATTER` in `GunSkins.ts`).
- **Movement:** `src/view/SkinLife.ts` holds one clock, the time since the last shot or cut, and the hits in a row. The shaders of guns and knives read them. There is no pass, draw call or program of its own. Aiming slows and dims everything, reduced motion stops the clock.
- **Others:** the gun in somebody else's hands wears the colours of the skin as bands in its vertices. The number travels as `skin` in the class and `sk` in the description of a player, both optional. Knives travel in no form.
- **A new gun** takes the series by itself as long as it has skins of its own. Its pictures come from `npm run guns`.
- The guns out of the box that are one of a kind, and the bow, take no paint.

## Order

1. Names, ids (old saves are carried over), values
2. Rifles, submachine guns
3. Shotguns, machine guns, marksman and sniper rifles
4. Pistols
5. Moves and sounds, pictures
6. Skins

## Inspect (done)

F looks at whatever is in the hands, as long as nothing is in reach that F would use (stations, gates, a teammate on the ground); I always does. Every kind of gun has its own sequence, every knife two that alternate. Shooting, aiming or reloading ends it at once. The movements are in `src/view/inspect.ts`, those of the knives in `src/view/KnifeHand.ts`.

## People (done)

Players, enemies and zombies are people in clothes. Three of them play: the runner with a tail and a running tube over the nose, the one in the hoodie with a scarf, the broad one in a quilted vest with a balaclava. Three tones of skin and hair make nine. The top carries the colour of the team, the number and the name of the show.

- **Sculpted, not modelled.** `src/view/people/clay.ts` melts soft shapes into each other and lays a net over them; `parts.ts`, `crew.ts` and `undead.ts` describe the bodies. Folds, ribs and quilting are part of the shape. A worker makes three sizes of every body while the menu is open.
- **Colours come last.** The net only knows what a spot is made of. `dress.ts` holds the colours and prints face, number and lettering on a sheet; the shader draws the borders between two materials, so they stay sharp on the coarsest net.
- **Movement** is in `src/view/Fighter.ts`: the hips ride on the standing leg, soles roll, hands lie on grip and handguard, half of a turn of the hand happens in the forearm.
- **Zombies** wore a number once. Six kinds, each with its own build, clothes and glow. A thin bar shows their health for two seconds after a hit; the boss has his on the screen.
