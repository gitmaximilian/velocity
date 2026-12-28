# The new arsenal

22 guns in 7 categories. Every one gets a new model, its own moves, its own sound and its own set of skins. Nothing is copied: shapes, names, maker marks and paintings are drawn here.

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

## Moves

Each reload kind (`mag`, `bullpup`, `belt`, `pump`, `cylinder`, `break`, `pistol`, `bolt`) is kept and gets its own second half: Karst knocks the old magazine out with the new one, the Reel takes its magazine off the top, the Baron drops all six at once, the Monarch works the bolt after every shot. Each gun gets its own short look when drawn and when inspected.

## Sound

One recipe per gun in `src/audio/guns.ts`: crack, body, mechanics, tail. The three makers differ in the mechanics: Halden clicks dry, Orsa clanks, Nox thuds. Both suppressed guns stay quiet for enemies too.

## Skins

Freely selectable like the knives, with a picture, without unlocking. The paint after kills goes away. Six for each gun: the plain one and five of its own, painted in code for the outline of that gun. Moods taken from what people love most, drawn anew: hand-painted beasts, comic panels, neon city, gold with ornaments, red laminate, asphalt with bright lines, cold printed waves, fade.

## Order

1. Names, ids (old saves are carried over), values
2. Rifles, submachine guns
3. Shotguns, machine guns, marksman and sniper rifles
4. Pistols
5. Moves and sounds, pictures
6. Skins

## After the guns: people

Players, enemies and bots get new bodies that look like people instead of robots: natural proportions, a face, hair, clothes with folds, softer movement. Athletic runners in streetwear, made for the white city, teams still told apart by colour at a glance. Comes after the skins and before the zombies, so the zombies are built on the new bodies.
