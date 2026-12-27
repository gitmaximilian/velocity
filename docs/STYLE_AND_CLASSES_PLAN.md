# Plan: one style, more guns, classes, scorestreaks, 144 Hz

Velocity should look and feel like one game: the bright, clean city of Mirror's Edge, the television show of THE FINALS, the guns and the clear match rules of Modern Warfare. All names, shapes, sounds and pictures stay our own.

## 1. Style

One sentence: **a white city in hard sunlight, one loud colour per place, and orange always means "you can move here".**

| Source | What we take | What we leave |
|---|---|---|
| Mirror's Edge | White surfaces, big flat colour blocks, blue shade, clear sky, route colour | Empty rooms, no enemies |
| THE FINALS | Broadcast graphics, slanted type, bold sponsors, readable team colours | Clutter, neon everywhere |
| Modern Warfare | Believable guns with many parts, calm HUD, classes, scorestreaks | Brown and grey, dirt, camouflage look |

Rules for everything that is drawn:

1. **Surfaces are calm.** 70 % white to light grey, 20 % the colour of the map, 10 % dark. Texture is felt, not seen: no noise, no rust carpets, large clean panels with thin joints.
2. **Each map owns one colour.** Yard: signal yellow. Skydeck: cyan. Pier 9: deep blue. Vienna Court: warm red brick. Terminus: green tile. Summit: violet shade on snow.
3. **Orange `#FF4B1F` is reserved** for routes: pads, ramps, ledges, pipes, wall run panels, and for the one main action in the interface.
4. **Shade is blue, never black.** Night is blue with warm windows.
5. **Edges are bevelled**, so they catch light. Fighters and guns use the same materials: matt polymer, brushed metal, one accent.
6. Fighters are athletes, not soldiers: light kit, clean colour blocks, visor. Team colour on torso, shoulder and visor.

Colours: Tarmac `#14202B`, Chalk `#F5F7F8`, Flare `#FF4B1F`, Cobalt `#2F5BFF`, Sodium `#FFC21A`, Fog `#A3B3BF`. Type: Archivo Variable. The width axis follows speed. Sentence case.

## 2. 144 frames per second

Measured before the work (Apple M4, 2560×1440, High, 7 bots): 13.4 to 13.7 ms per frame. Budget for 144 Hz: 6.9 ms.

| Cost | ms | Measure |
|---|---|---|
| Ambient occlusion | 3.3 | Fewer samples at a third of the size, wider blur |
| 4× multisampling | 3.3 to 4.2 | Edge filter in the final pass, multisampling only on Ultra |
| Shadow map | 1.3 to 1.9 | Tighter window, drawn every second frame |
| Glow | 0.3 to 1.5 | Start at a quarter of the size, one level less |
| Game code | 2.1 | Keep |

- The resolution controller aims at the refresh rate of the screen, not at 60. New setting: target frame rate (screen, 60, 120, 144, 240).
- Done when High stays under 6.9 ms on average on all six maps at 1440p on the M4.

## 3. Guns

21 instead of 12. New: Lynx (bullpup rifle), Sable (heavy submachine gun), Swift (tiny and very fast), Heron (light marksman rifle), Anvil (light machine gun), Lance (fast sniper), Fang (machine pistol), Jay (burst pistol), Stub (sawn-off shotgun). Triton stays the burst rifle.

- **Models:** own silhouette for every gun, recognisable as a black shape. Separate moving parts: bolt, magazine, trigger, slide, cylinder, pump.
- **Hands:** gloves with fingers on grip and handguard, forearms with sleeve in the kit colour.
- **Animation:** springs for sway, landing, slide tilt, sprint pose; staged reload per gun type; first raise; inspect; melee; throw; last round locks the slide.
- **Recoil:** about 40 % less climb. Half of it settles by itself. The gun moves, the view stays calm.
- **Sound:** every gun has its own voice: crack, body, mechanics, tail. Tail depends on room and distance.

## 4. Classes

Five slots, freely editable, chosen in the menu, on the death screen and with `B`.

- Primary with five attachments, secondary (pistols, machine pistol, sawn-off) with attachments
- Lethal: frag, sticky charge, fire bottle
- Tactical: flash, smoke, stim
- Two perks out of six: Sprinter, Fast hands, Scavenger, Ghost, Padding, Tracker
- Three scorestreaks
- Quick melee for everyone

## 5. Scorestreaks

Points since the last death fill the bar: elimination 100, headshot +50, assist 50, zone 150. Every streak is earned once per life, then waits until it is used, also after death.

| Streak | Points | Effect |
|---|---|---|
| Radar | 300 | Opponents on the radar for 20 s |
| Jammer | 400 | Opponents lose their radar for 20 s |
| Resupply | 450 | Health, ammunition and throwables for the team nearby |
| Sentry | 600 | Turret with 45 s of battery, can be shot |
| Airstrike | 750 | Line of blasts at the aimed spot |
| Wingman | 850 | Drone above you that shoots for 30 s |
| Overdrive | 1000 | Faster feet and hands for 15 s |
| Gunship | 1400 | Circles the map for 25 s and fires at everyone in the open |

Bots earn and use them too. The host decides, guests ask.

## 6. HUD and menus

- English is the default language everywhere, also on signs in the maps. German stays available.
- HUD: health and equipment bottom left, gun and ammunition bottom right, streaks on the right edge, score in the middle on top, radar top left. Same margins on all sides. Numbers without boxes.
- Kill feed with gun silhouettes. Score events rise next to the crosshair and add up.
- Menu: the live map is the background. Big slanted modes on the left, start on the right, class with a rendered gun.
- Class editor: slots on top, items as silhouettes, gun in the middle, values compared with the equipped one.

## 7. Maps and fighters

Same layouts and collisions, new surface: materials, colour blocks, signs, skyline, sky, light. Routes in orange. Fighters rebuilt in the kit of the show.

## 8. Own additions

- Quick melee, throwables with a visible arc for the fire and smoke area
- Time to kill and recoil pattern shown in the class editor
- Bots with classes, throwables and streaks
- Pictures of all guns generated from the models, so menu and kill feed never go stale

## 9. Order

1. Shared contracts: types, tables, stored classes, network messages
2. In parallel: guns and hands, surfaces and fighters, sound, interface
3. Rules: classes, throwables, streaks, bots, rooms
4. Frame rate
5. Look at every map, every gun and every screen; tests; numbers
