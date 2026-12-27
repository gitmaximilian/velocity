# Velocity

Fast 3D shooter in the browser. Slide, run along walls, dive, break the cover. Alone against bots or with up to four people by link. No game server, no purchases, no data collection.

Play: https://velocity.maximilianauer.at

## Play with friends

1. Open the page, choose "With friends", then "Create room".
2. Send the link or the room code.
3. Everybody opens the link. Bots fill the empty places.

Devices connect directly. If a network does not allow that, traffic goes encrypted through a public relay. If the host leaves, someone else takes over.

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
| 3, 4, 5       | Scorestreaks                  |
| B             | Change class                  |
| Middle button | Mark a place or an opponent   |

Everything can be changed in the settings. Controller and touch work too.

## What is inside

- Eight modes: free for all, team match, zones, elimination, gun ladder, duel, night shift, parkour with ghost and course of the day
- Six maps and a training course, each by day, at dusk and at night, plus a map editor
- 21 guns with parts, five classes with sidearm, throwables, perks and three scorestreaks each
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
| `npm run ttk`                          | Time to kill per gun and distance                         |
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
