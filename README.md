# Skyline Rings — Golden Hour Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/tuyullsxx3-prog/skyline-rings/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/tuyullsxx3-prog/skyline-rings/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entry for the make.fun bounty **best-flight-game-20261219-1200**:
https://make.fun/bounty/best-flight-game-20261219-1200

A 3D flight game at golden hour. Lift off from runway 36 at a coastal airfield,
thread **8 glowing target rings** over the lit city, the bay, the surf line and
the foothills, then line up on final and grease the landing back home. You are
scored on rings, time and landing quality (sink rate, alignment, touchdown
speed) for a rank from C to S.

The world is fully procedural and offline: a gradient sunset sky with sun glow,
heightfield terrain with snow-capped peaks, a specular ocean, a window-lit
coastal city, pine forests, drifting clouds, a marked runway with edge and
approach lights, hangars and a control tower. The jet trainer is code-built
(swept wings, winglets, intakes, nav lights and strobes) with a chase camera
and a cockpit camera whose instrument panel — airspeed, altitude, attitude,
throttle, vertical speed, heading and warning lamps — is lit and live. The HUD
shows airspeed, altitude, vertical speed, a compass tape, an artificial
horizon, throttle, a terrain minimap and a target bearing arrow. Engine hum,
wind, ring chimes and jingles are procedural WebAudio; there are no audio files.

## Controls

| Input | Action |
|---|---|
| W / S (or Shift / Ctrl) | Throttle up / down |
| Mouse or ← → ↑ ↓ | Bank and pitch (up = climb) |
| A / D | Rudder / ground steering |
| Space | Air brake / wheel brake |
| C | Chase / cockpit camera |
| R | Restart |
| P | Pause |

Rotate at about 80 kt, follow the golden beacon to the next ring, watch the
stall warning at low speed, and land gently on runway 36 (heading north).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server works too — `game/index.html` is self-contained and
makes no network requests (three.js is vendored under `game/vendor/`).
Staged screenshot scenes: `?shot=hero|cockpit|ring|landing&seed=1`.

## Handing in

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Built for make.fun — join with referral code `rsp23kjf`: https://make.fun/r/rsp23kjf
