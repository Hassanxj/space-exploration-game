[![bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Hassanxj/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Hassanxj/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Kestrel Salvage

A complete, original space exploration game: fly a salvage tug around the derelict
**Halcyon ring station**, scan its six wrecks, cut them free with the beam, and haul
them back to the bay before your hull gives out.

Bounty: [Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

## The loop

1. **Scan** — press `Q`. The scanner pings the nearest wreck in range and locks it
   on with corner brackets, a name and a distance readout.
2. **Fly** — `WASD` / arrow keys. Thrust builds speed and bleeds off with friction;
   the camera follows with a deadzone and eases behind you. Click the field to set
   a nav marker.
3. **Cut** — fly within reach and hold `Space`. The beam chews through the wreck
   while sparks fly; the cut lands with a hit stop and a burst of debris.
4. **Haul** — the wreck hangs under your tug. Bring it to the green **BAY** ring at
   the top of the station to deposit it for credits and refuel.
5. **Upgrade** — at the bay, spend credits: `1` Beam Mk II (cut twice as fast),
   `2` Fuel Tank +50, `3` Thrusters +35%.
6. **Win** — finish the six-find manifest. Lose the run if your hull hits zero on
   debris or the ring itself.

Fuel drains while you burn and refills at the bay, so every route is a decision:
a long burn out to a far wreck costs fuel you need for the haul home.

## Controls

| Key | Action |
| --- | --- |
| `W` / `↑` | Thrust |
| `A` / `D` or `←` / `→` | Turn |
| `S` / `↓` | Brake |
| `Q` | Scan for the nearest wreck |
| Hold `Space` | Cut with the salvage beam |
| Click | Set a nav marker |
| `1` / `2` / `3` | Buy upgrades (at the bay) |
| `P` / `Esc` | Pause |
| `R` | Fly again after the run ends |

## Screenshots

The three screenshots in `screenshots/` are real renders of this game's own code,
staged by `game/src/shots.js` (`?shot=cover|salvage|progress&seed=7`): the cover
shows the tug cutting a wreck with the ring, the planet, the log and the manifest
all in frame; the second is mid-salvage; the third is the run's progress with four
finds hauled home.

## Play it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

No build step, no network requests: static files under `game/`, plain 2D canvas
pixel art drawn in code, synthesised WebAudio sound effects, no assets.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

## Source layout

- `game/src/config.js` — constants, palette, the six wrecks, the upgrades
- `game/src/random.js` — seeded random (mulberry32); a seed replays the same field
- `game/src/world.js` — the simulation: flight, scanning, cutting, hauling, upgrades
- `game/src/render.js` — all pixel art: planet, nebula, ring station, tug, HUD
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised sound effects (WebAudio, no files)
- `game/src/shots.js` — the deterministic screenshot scenes
- `game/src/main.js` — boot and the one fixed-step loop
