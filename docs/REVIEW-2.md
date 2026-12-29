# Review 2, 29 December 2026

Seen and measured in the finished build of `ea3ce0f` on an M4: the real game played by a script that uses keys and mouse (rounds 1, 8, 10, 20, 25, 30, every map), 80 pictures of all ten maps by day and night, all menus on a computer and a phone, every sight, a room of four, simulated nights up to round 41, frame times without the limit of the screen. The pictures were made for this review and are not in the repository.

**Not judged:** sound (nobody can listen here), a real gaming PC, rooms across two internet connections, a real phone, a controller.

Severity: critical, important, small.

## Marks

| Area | Mark | Why |
|---|---|---|
| First impression | 6 | Loads in under 2 s, the start screen is clear and good looking. But the night shift starts without a word about market, box or boards. All a new player reads is "Switch on fuse 1 of 3" |
| Night shift | 7 | Rich and without end, every round pays. From round 10 on the only decisions are which number goes up |
| Belfry | 7 | Most beautiful map by night, the job line says what to do. Scripted players get stuck there more often than elsewhere |
| Maps | 7 | No holes, every place can be reached. By night five of ten are one single blue, their loud colour drowns |
| Guns, knives, skins | 7 | Own shapes, good hands. The sights are thicker than they need to be |
| Movement | 8 | Tests cover hops, slides, walls and very high speed. No fault found |
| Bots, zombies, figures | 7 | Zombies are readable people, but dark blue on dark blue by night, and up close they fill the picture |
| Other modes | 7 | Free for all, zones and elimination played without an error |
| Rooms | 4 | Two real faults: a guest can fall out of the room without noticing, and short presses of F get lost |
| Performance | 6 | Even at 60 pictures a second, but regular long frames with a horde, worst on Belfry |
| Interface | 7 | Clean and consistent. Small type without a background is hard to read on yellow, white and in beams of light |
| Code | 7 | Strict types, 530 tests, no known holes in packages, nothing private in the repository. 35 exports nobody uses |

## Marks after the work

Second tour on the final build (`316f7bf`), same reviewer, so take the numbers as a direction.

| Area | Before | After | Why |
|---|---|---|---|
| First impression | 6 | 8 | Hints lead through the first night, the menu is calmer, a match can be set up before it starts |
| Night shift | 7 | 8 | A trophy after every boss changes how a run plays, a warning shows who strikes from behind |
| Belfry | 7 | 8 | All 28 of the horde arrive, clear evening sky, brighter nights |
| Maps | 7 | 8 | White is white by day, every night has the colour of its map. Terminus and the inside of the dam stay plain |
| Guns, knives, skins | 7 | 8 | Thin sights, natural arms, a bonus series of three, eight new skins, six of them alive |
| Movement | 8 | 8 | Unchanged on purpose |
| Bots, zombies, figures | 7 | 7 | Reload and run with real arm movement, but guns of others show only the colours of a skin |
| Other modes | 7 | 7 | Bots, goal and length can be set, the modes themselves are the same |
| Rooms | 4 | 7 | Guests stay, every press of F counts, a reload brings you back. Not tried across two internet connections |
| Performance | 6 | 7 | Way finding and new figures no longer stop the game. Yard with 28 zombies: 115 pictures a second on the M4, 114 before the light, guns and skins |
| Interface | 7 | 8 | Readable small type, a sober crosshair with the real spread, a bar for the reload |
| Code | 7 | 7 | 620 tests instead of 530. A few unused exports are left |

Still not judged: sound, a real gaming PC, two internet connections, a real phone, a controller.

## Confirmed faults

- **F1, critical: a guest makes itself the host of a room that still has one.** Room of four on Belfry: the last guest ended with `host: true`, round 2 and an empty bag, while the other three played on together in round 1. While a guest builds the map, `Session.receive` puts messages aside without noting that the host is alive (`src/net/Session.ts`, `held`). After 15 s it picks a new host, in the end itself, and nothing ever brings it back. *Fix:* every message counts as a sign of life, and a host without people gives way to one that has them.
- **F2, critical: short presses of F get lost for guests.** 20 presses each: the host saw 15 (20 ms), 16 (45 ms) and 7 (90 ms). A guest only reports "F is down now" thirty times a second, on a line that may lose packets, and the host looks once per picture. *Fix:* count the presses and send the count.
- **The open suspicion from Belfry** (neither F nor bow for a guest under load) fits F1: a guest that has become its own host keeps playing, but nothing the real host does reaches it. F2 makes the same place worse. Not proven to be the cause that day.
- **F3, important: the way finding of the horde stops the game for 9 ms, three times a second.** `NavGrid.flow` takes 8.7 to 9.2 ms on Belfry and 4.6 ms on Yard. Together with the picture that is more than the 16.7 ms of a 60 Hz screen, and far more than the 6.9 ms of 144 Hz. *Fix:* flat arrays instead of objects, and the work spread over several steps.
- **F4, important: every new figure can cost up to 12 ms.** three.js measures each skinned body point by point when it is first drawn (`computeBoundingSphere` in the profile). *Fix:* give it the known size.
- **F5, important: small type disappears.** Points in yellow on the yellow floor of Yard, "3 left" in front of a beam of light, the job line on snow. *Fix:* a quiet dark plate behind these lines, slightly larger type.
- **F6, small: zombies in front of the eye fill the whole picture** (Terminus, round 8). *Fix:* dissolve what is closer than an arm's length.
- **F7, small: map names cut off** in the start screen ("Termi…", "Velodr…", "Glass…").
- **F8, small: "Begin with 1 perks by chance"** in the workshop.

## Suspicions

- Belfry is harder than the rest: a scripted average player falls in round 9, 9, 9 and 12, on Summit in 9, 14 and 14, on Yard once in 24. Script players run into dead ends that people see, so this is not a reason to change numbers.
- One place on the upper floor of Terminus (-7.2, 4.3, 12.6) held the script player for good, next to a closed gate.
- With 28 zombies the M4 reaches 82 to 90 pictures a second without a limit, and the resolution drops to 55 %. How a gaming PC does can only be measured there.

## Matters of taste

- **T1: sights.** Reflex and holo have thick frames, the reflex has a heavy roof. All of them should have thin, even, symmetric frames (wish of Max, 29 December).
- **T2: night light.** Belfry shows how much warm light around lamps does. The other maps deserve the same in their own colour.
- **T3: a round should ask a question.** Shopping is always "more of it". A choice between three things you cannot buy would make runs differ.

## The ten changes with the largest effect

1. Guests stay in their room (F1)
2. Every press of F counts (F2)
3. No more pauses for way finding (F3) and new figures (F4)
4. After every boss: choose one of three trophies, each changes how you play
5. A warning at the edge of the screen when somebody raises an arm behind you
6. Short hints in the first night: market, boards, box, bosses
7. Readable small type (F5)
8. Thin, symmetric sights (T1)
9. Light in the colour of the map by night (T2), and a rim of light on zombies
10. The last page says what took you down and what the scrap is enough for

## Good, and to stay as it is

Movement and its speed, aiming, the knives, the class editor, the market with "Worth it now", bosses with names and announcements, the look of Belfry, joining a room (under 3 s for three people), going on after the host has left with bow, feathers and points intact, no running costs.
Of the first review all points hold, apart from legibility: that one was solved for the crosshair, not for small type.

## What comes later or not at all

- Stronger bots, faster zombies, harder early rounds: fixed by Max.
- Splitting `Play.ts`: no player notices it.
- A world ranking: needs a server.
