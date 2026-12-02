# Sunset Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Rujekk/best-racing-game-20261202-2000-repo/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Rujekk/best-racing-game-20261202-2000-repo/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sunset Ridge Grand Prix is a complete top-down racing game that plays offline
in a desktop browser from its own static files. You are car 7, the orange
car, on the grid of a hillside circuit cut through grass, trees and
red-and-white kerbs — three laps against three rivals, each with its own
racing line and pace.

Drive with W A S D or the arrow keys (Up accelerates, Down brakes and
reverses, Space is the handbrake), steer through the corners, and stay on the
asphalt: the grass is slow. The finish line is a real chequered line, and a
lap only counts after you have passed all four quarter gates, so cutting
across the infield earns nothing. The HUD shows the lap counter, your
position, the race clock, best and last lap times, a speedometer in km/h and
a live minimap; the countdown, the final-lap call, the wrong-way warning and
the results screen are all part of the race. P pauses, R restarts, M mutes
the synthesised engine hum. Clicking works too: the title and results
screens have real buttons.

The game is drawn entirely on a canvas from code — the spline circuit, the
kerbs, the trees, the cars and the skid marks — with sounds synthesised live
from oscillators. No build step, no network requests, no external assets, no
vendored library.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. `main.ts` copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` there with `buildDossier`
from `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page and its styles
- `game/src/config.js` — the circuit, the car physics and the race setup
- `game/src/random.js` — the seeded random source behind the scenery
- `game/src/track.js` — the closed spline circuit, gates and scenery
- `game/src/car.js` — car physics and the rival AI
- `game/src/world.js` — laps, gates, timing, positions and bumps
- `game/src/render.js` — all canvas drawing, the HUD and the click layout
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised engine and race sounds
- `game/src/shots.js` — the prepared scenes behind the screenshots
- `screenshots/` — three renders of the game itself (see `shots.json`)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
