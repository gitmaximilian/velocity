# Review, 28 December 2026

Everything below was seen or measured in the running game (`675fcf8`): about 250 pictures of all menus, all maps at three times of day, all 22 guns and all knives, eight modes played by a script, bot matches on every map in four modes, two browsers in one room, and frame times on an M4. Guesses are marked as guesses.

Effect and effort: high, medium, small.

## What already holds up

No work planned here, the numbers are the reason:

- 60 fps on all six maps in a fight with seven bots (1470 × 830 at double density): 99 % of frames under 16.8 ms, longest 17 ms.
- Memory after six maps in a row: 102 to 108 MB, no growth in geometries or textures that would point to a leak.
- Eight modes without an error or a standstill. Rooms: joining takes 2 s, leaving and coming back works, the match goes on when the host leaves.
- Bots stand still for 0.3 to 4.8 % of their time.

## 1. Faults and things in the way

- [x] **1.1 Upright phone: the display runs into itself.** Radar and score overlap, the health bar runs through the ammunition and the speed. Seen at 390 × 844. You cannot read health or rounds. Fix: own layout for narrow screens. *Effect high, effort small*
- [x] **1.2 Phone: the class editor seems broken.** Tapping "Optic" marks the button, but the list of optics is a full screen further down. Seen upright and sideways. Fix: open the list right below the gun. *Effect high, effort small*
- [x] **1.3 Phone: the play button is out of the picture.** At 390 × 844 the start screen ends above it. Fix: keep it at the bottom edge at all times. *Effect high, effort small*
- [x] **1.4 The crosshair disappears.** Two pixels of white in a white city, with a faint shadow. On Yard and Skydeck it cannot be found against walls and enemies. Fix: dark outline, choice of colour. *Effect high, effort small*
- [x] **1.5 Hit marks are too quiet.** Same white, same thickness, over a white and red enemy. The most important answer of a shooter gets lost behind the muzzle flash. Fix: outline, stronger mark for head and kill. *Effect high, effort small*
- [x] **1.6 Shell cases as big as bricks.** At the hip every shot throws a yellow block through the right half of the picture. *Effect medium, effort small*
- [x] **1.7 Blind in the bush.** On Vienna Court you can stand in a hedge or treetop, and leaves fill the whole picture. Fix: leaves close to the eye dissolve. *Effect medium, effort small*
- [x] **1.8 Score inside the scope.** The score plate covers the top of the lens, where the target often is. *Effect medium, effort small*
- [x] **1.9 Terminus ignores the time of day.** Day, dusk and night are the same picture, the choice does nothing. Fix: real evening and night light in the station. *Effect medium, effort small*
- [x] **1.10 Zone marks lie over the radar** when the zone is behind you. *Effect small, effort small*
- [x] **1.11 Folded flip knife:** the tip sticks out at the back for a moment. *Effect small, effort small*
- [x] **1.12 Exports nobody uses** (30 according to knip). *Effect small, effort small*

## 2. Feel

- [x] **2.1 Submachine guns have no job.** `npm run ttk`: at 5 m the Hammer kills in 203 ms, the Kestrel in 231, but Swift 268, Wasp 255, Vesper 281. So the assault rifles win at every distance, also where submachine guns should shine. Fix: submachine guns fastest up to about 12 m, rifles from 12 to 35 m, marksman rifles beyond. *Effect high, effort small*
- [x] **2.2 Distance hardly matters.** Hammer, Triton, Mule, Anvil and Pike kill equally fast at 5 and at 60 m, no map is longer than that. The choice of gun is a matter of taste instead of a decision. Fixed together with 2.1. *Effect high, effort small*
- [x] **2.3 Pike beats everything from the middle on:** 200 ms with two hits, one hit to the head. Fix: slower second shot. *Effect medium, effort small*
- [x] **2.4 Muzzle flash hides the target.** From the hip the flash sits right beside the crosshair and outshines it, the barrel glows along its whole length. *Effect medium, effort small*
- [x] **2.5 Bots on Terminus stand still more often.** Found: they cut corners across the side of the four ramps, where the ramp is a wall. The grid now lets nobody onto a ramp from the side and the corner cutting checks the height of every step: 49 seconds of standing still in four minutes with seven bots became 7. *Done with the bigger maps*

## 3. Looks and interface

- [x] **3.1 The result screen has nothing to say.** Table on the left, a mostly empty box on the right. No best moment, no goal, no reason to go on. Fix: what you achieved, what is nearly done, what comes next. *Effect high, effort medium*
- [x] **3.2 Empty floors on Yard, Skydeck and Pier.** Large white areas without any mark, all three look alike when you look down. Fix: markings in the colour of the map. *Effect medium, effort medium*
- [x] **3.3 Settings hang on the left.** Looked at again and measured: the rows stand in the middle of the window, only the tabs are on the left. My first impression was wrong, nothing changed.
- [x] **3.4 Knives without a picture** in the class editor, while all guns have one. *Effect small, effort small*
- [x] **3.5 Crosshair without a preview** in the settings. *Effect small, effort small*
- [x] **3.6 "Mit Freunden" breaks into two lines** in the phone menu. *Effect small, effort small*

## 4. Reasons for a second round

- [x] **4.1 Levels give nothing.** Level 21 looks the same as level 1, nothing is ever unlocked by it. Fix: gloves and sleeves in colours that come with levels, visible in every second of the game. Nothing that was free so far gets locked. *Effect high, effort medium*
- [x] **4.2 Challenges are hidden in the profile.** You never see them before or after a round. Fix: on the start screen and with progress on the result screen. *Effect high, effort small*
- [x] **4.3 No reward for staying.** Fix: a winning streak gives more XP per round and is shown. *Effect medium, effort small*

## 5. Second look, after everything above

- [x] **5.1 "You are down" stood on the screen twice,** with your own name. Now once, and it talks to you.
- [x] **5.2 Own muzzle flash burned a bright strip onto the top of the gun.** The light now sits above the barrel.
- [x] **5.3 Result table cut off in low windows.** It gets the room, the list of tasks gets shorter.
- [x] **5.4 Table heading in the night shift was written in small letters.**

## Left out on purpose

- **More guns, maps or modes:** 22 guns, 6 maps and 8 modes are plenty. Balance and reasons to play help more.
- **World ranking:** needs a server and protection against cheating, so running costs.
- **Stronger or smarter bots:** they were made weaker on request.
- **Other colours for Pier (blue like your own team):** name tags and radar tell friend from foe, the colour is part of the look.
- **Splitting `Play.ts` (1,788 lines):** no player notices, and the risk of new faults is real.
- **Frames that take longer while other programs load the machine:** the resolution already reacts to that, the rest is outside the game.
