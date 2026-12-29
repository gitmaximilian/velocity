# Velocity

Fast 3D shooter in the browser. Slide, run along walls, dive, break the cover. Alone against bots or with up to four people by link. No game server, no purchases, no data collection.

**Play: https://velocity.maximilianauer.at**

![A team match in the Vienna Court](docs/game.jpg)

A project for fun by [Maximilian Auer](https://maximilianauer.at/projects/velocity/).

## Play with friends

1. Open the page, choose "With friends", then "Create room".
2. Send the link or the room code.
3. Everybody opens the link. Bots fill the empty places.

Devices connect directly. If a network does not allow that, traffic goes encrypted through a public relay. If the host leaves, someone else takes over, and whoever reloads the page comes back into the match.

## Run it yourself

Node 22 or newer.

```bash
npm install
npm run dev
```

## Keys

| Key           | Action                        |
| ------------- | ----------------------------- |
| W A S D       | Move, Shift sprints           |
| Space, C      | Jump, slide                   |
| Mouse         | Fire, aim with the right side |
| R, 1, 2       | Reload, main weapon, sidearm  |
| G, T, V       | Lethal, tactical, melee       |
| Q             | Back to the last weapon       |
| 3, 4, 5       | Scorestreaks                  |
| B             | Change class                  |
| F             | Use, otherwise inspect        |
| Middle button | Mark a place or an opponent   |

Everything can be changed in the settings. Controller and touch work too.

## Movement

Speed is something you build up, not something you switch on. The training course has a station for every move.

| Move        | How                                                                                                                                                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slide       | C while sprinting. Pressed in the air it starts on touchdown. Held at walking pace it crouches                                                                                                                                     |
| Slide hop   | Jump out of a slide and keep its speed                                                                                                                                                                                             |
| Bunny hop   | Works like Counter-Strike with `sv_airaccelerate 100`, only that holding Space is enough. In the air let go of W, hold A and turn left, then D and right. The faster and smoother you turn, the more speed you win, up to 120 km/h |
| Wall run    | Hold Space along a wall at sprint speed                                                                                                                                                                                            |
| Wall kick   | Press Space again. A kick to another wall starts a new run                                                                                                                                                                         |
| Climb       | Run at an edge with Space held, your speed stays                                                                                                                                                                                   |
| Dive, dodge | Alt and E, in any direction                                                                                                                                                                                                        |

Jump can be put on the mouse wheel in the settings.

`3` draws the knife: Karambit, Flip or Butterfly in nine finishes, chosen for each class. Left click cuts, right click stabs, both while running too. `F` inspects whatever you hold, every gun and every knife with its own moves. `Q` goes back to the last weapon.

Press `X` for a vision pulse: for a few seconds it shows every enemy within 40 metres through walls. It is ready again after 14 seconds.

## What is inside

- Eight modes: free for all, team match, zones, elimination, gun ladder, duel, night shift, parkour with ghost and course of the day
- Shooting range with targets from 10 to 100 metres, standing, running, jumping and dodging, with damage, kill time and accuracy
- Ten maps and a training course, each by day, at dusk and at night, plus a map editor
- 25 guns, three of them bonus designs, with six part slots, eight sights for every one of them (from a dot without zoom to thermal, also both in one), and sidearms that can carry a whole match
- Five skins of its own for every gun and eight more for all guns and knives, six of them moving, all free to pick
- The night shift: endless waves with a market, wonder weapons only from the box, bosses, and one of three trophies after each boss
- A crosshair that shows the real spread, and a point for the knife
- Bots, goal, length and difficulty can be set before every match
- Players and zombies sculpted in code, with clothes, masks and numbers
- Five classes with two guns, throwables, perks and three scorestreaks each, and one for the night shift: a plain pistol of your choice, a knife and throwables
- Levels with eight outfits for gloves and sleeves, three tasks a day, two a week, and more XP for every win in a row
- Eight scorestreaks: radar, jammer, resupply, sentry, airstrike, wingman, overdrive, gunship
- English and German, colour modes, subtitles, less motion, FPS counter, target frame rate
- Can be installed and works offline against bots

## Commands

| Command                                | What it does                                              |
| -------------------------------------- | --------------------------------------------------------- |
| `npm run check`                        | Lint, format, types and unit tests                        |
| `npm run build && npm run test:e2e`    | Plays the finished build in a browser                     |
| `npm run maps`                         | Checks that every spawn, zone and ring can be reached     |
| `npm run sim -- 10 tdm`                | Ten minutes of bots per map, heat maps in `docs/heatmaps` |
| `npm run bots`                         | How long somebody survives in the open, per difficulty    |
| `npm run ttk`                          | Time to kill per gun and distance                         |
| `npm run night -- 12 yard 2`           | Night shift to round 12 with two people, pace per round   |
| `npm run pictures`, `npm run guns`     | Renders map pictures, icons and gun pictures              |
| `npm run trailer`                      | Records `docs/trailer.webm`                               |
| `npm run build && npx wrangler deploy` | Puts the build online (`wrangler.jsonc`)                  |

## Structure

| Folder                                          | Job                                                             |
| ----------------------------------------------- | --------------------------------------------------------------- |
| `src/sim`                                       | Rules without graphics: match, arsenal, bots, horde, navigation |
| `src/modes`                                     | One object per mode                                             |
| `src/player`, `src/physics`, `src/weapons`      | Movement (120 Hz), collision, guns and classes                  |
| `src/maps`                                      | Maps, building blocks, own maps                                 |
| `src/view`                                      | Everything visible                                              |
| `src/net`                                       | Rooms. The host decides, guests predict their own movement      |
| `src/core`                                      | Shell, running match, input, storage, progress                  |
| `src/ui`, `src/i18n`, `src/audio`, `src/editor` | Interface, texts, sound, editor                                 |

With `?debug` in the address the game is available as `window.velocity` in the console.
