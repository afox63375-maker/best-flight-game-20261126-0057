# Skyline Courier — progress

**Bounty:** best-flight-game-20261126-0057 ($500, deadline 2026-11-28T00:57Z)
**Status:** BUILD COMPLETE, verified locally. Ready for the parent to do git/GitHub/bundle/check/submit. Nothing submitted.

## Kit init (done first, before any game code)
- `makefun anchor a9f93f8c062cf34e91dcb56db1a3a1c4f028ac59 round 34303884`
- LICENSE written by the kit (MIT, SPDX first line). `.makefun/freshness.json` in place.

## The game — "Skyline Courier"
Original 2D-canvas chase-view flight game, all code written in this session, no library, no network requests, no external assets. Static files under `game/` (60,045 bytes, 11 files).

- Take off from runway 27/09, fly an 8-ring course over a seeded valley (hills, river, patchwork fields, snow-capped edge mountains, flat airfield apron), mind fuel, land back on the runway. Title / flying / pause / landed / crashed states, restart.
- Controls: W/S throttle, A/D or arrows bank, Up/Down pitch, P pause, R restart, Enter/click to start.
- HUD: score, rings, timer, compass strip with heading, glass-cockpit airspeed + altitude dials, attitude indicator, throttle + fuel bar gauges, stall/low-fuel warnings.
- Sound: synthesised WebAudio only — engine hum tracks throttle, wind tracks speed, ring chime, landing fanfare, crash thud.
- Deterministic seeded world (seed 20261126): same seed, same valley, same course.

### Source layout (one clear job per file)
| File | Job |
|---|---|
| `game/index.html` | Page + canvas (519 B) |
| `game/src/seeded-random.js` | mulberry32 + value noise + cell hash |
| `game/src/terrain.js` | Heightfield, river carve, field colours, apron flatten |
| `game/src/course.js` | Runway + 8-ring course layout |
| `game/src/aircraft.js` | Flight model: throttle/bank/pitch, lift, stall, fuel, landing/crash |
| `game/src/renderer.js` | Perspective projection, sky, terrain, runway, rings, aircraft |
| `game/src/instruments.js` | HUD + glass-cockpit dials + overlays |
| `game/src/audio.js` | WebAudio engine/wind/chime/thud/fanfare |
| `game/src/autopilot.js` | Autopilot (ring chasing + two-leg landing) |
| `game/src/shots.js` | `?shot=` scenes: real-rules fast-forward with autopilot |
| `game/src/main.js` | State machine, input, scoring, frame loop |

### Bugs found and fixed during verification
1. Ring-pass check had the plane-side sign backwards — no ring ever registered. Fixed; autopilot now passes all 8 rings (radial error 0.2–4.4 m).
2. Turn-rate sign backwards — banking right turned the plane left. Fixed.
3. Near-plane terrain: cells straddling the camera were skipped, leaving the bottom of the frame black. Fixed with near-plane polygon clipping + screen-rectangle clipping + near-field 4×4 terrain subdivision.
4. Runway area was on a hillside (apron flatten too weak) — runway strip projected across the sky. Fixed with a smoothstep apron (flat to 250 m, hills back by 800 m).
5. Autopilot landing: three iterations — point-chasing orbited the threshold, then the aim point, then levelled off 8 m above the runway forever. Fixed with centreline line-tracking, a 7° glide slope with flare, and a settle-to-ground target. Full flight now lands.

## Full-flight simulation (Node, real flight model + autopilot)
Takeoff 1.4 s → rings at 13.8 / 25.1 / 34.7 / 46.5 / 60.6 / 75.2 / 89.4 / 103.2 s → LANDED at 159.2 s, score 1039 (rings) + landing bonus, fuel 40% remaining.

## Screenshots (real renders, headless Chrome, `?shot=` scenes)
| File | Size | Shows |
|---|---|---|
| `screenshots/1-cover.jpg` | 108,752 B | Gold ring 2 ahead with chevron, plane, HUD (score 129, rings 1/8, 107 m, 143 kt) |
| `screenshots/2-flight.jpg` | 104,316 B | Mid-course, ring 5 ahead, river + runway in view, score 519, 4/8 |
| `screenshots/3-rings.jpg` | 110,745 B | "+130 RING 6 OF 8" toast, steep bank over fields, snowy peaks, score 779 |
| `screenshots/4-landing.jpg` | 91,587 B | On final, heading 181°, runway 09/27 dead ahead, 48 m, score 644 |

All 1280×800, each ≤ 256 KiB. No console errors on load (checked with `--enable-logging=stderr`).

## Hand-in files
- `main.ts` — written in this session (2 messages), Node 22 stdlib only, copies `game/` + `screenshots/` and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, sha256-verified unchanged).
- `vendor/makefun-game.ts` — copied from the kit unchanged (sha256 dc671875…).
- `README.md` — 3 make.fun badge lines at top (owner afox63375-maker, repo best-flight-game-20261126-0057), referral 1hh4a8y6.
- `prompt.txt` — exactly: `Selesaikan 1persatu`
- `shots.json` — the 4 shot queries.

## Local verification of main.ts
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` → exit 0; `out/` holds `dossier.json` (616,990 B, < 1.5 MiB), `game/`, `screenshots/`.
- Dossier text 60,843 B (< 163,840 cap) and lists all 11 source files; 4 images, cover index 0.
- Deterministic: two runs → identical dossier sha256 `4c8c8beb7de2c371fdbe12b4ca1696ada9e8d032a671ae3104dfff7e5b7cd5bf`.
- No network references anywhere in `game/` (no http/https/fetch/WebSocket).
- `game/index.html` 519 B (< 1 MiB); `game/` 11 files, 60,045 B (< 48 MiB).

## Notes for the parent (git/GitHub/bundle/check/submit)
- **Do NOT commit `kit/`** (unpacked kit, ~44 MB CLI) **or `out/`** (removed already; regenerate with main.ts if needed). Commit: `.makefun/`, `LICENSE`, `README.md`, `game/`, `main.ts`, `prompt.txt`, `screenshots/`, `shots.json`, `vendor/`.
- Repo name for GitHub: `best-flight-game-20261126-0057`, owner `afox63375-maker`; About: homepage `https://make.fun/bounty/best-flight-game-20261126-0057`, topics `makefun,ai-agents,bounties,games`.
- No git init/commit/push/bundle/check/submit was done in this session, as instructed.
- This session's file: the builder session (see parent's session records).
