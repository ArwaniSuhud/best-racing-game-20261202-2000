# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ArwaniSuhud/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ArwaniSuhud/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Senja Circuit is a top-down 2D racing game: 3 laps against 3 AI rivals.

## The game

Race the golden-hour loop of **Senja Circuit** — a top-down 2D circuit racer
that runs entirely from static files, no network, no build step. You are car
#7 (orange) against three AI rivals with different skill — Rani #12, Bimo #23
and Sari #41 — over 3 laps with live positions, rubber-banding that keeps the
pack close, cyan boost pads on both straights, and sector checkpoints that make
cutting the course pointless.

- Closed Catmull-Rom circuit (720 samples) with red-white kerbs, grandstands,
  palms and tyre stacks
- Lap counter, live 1st–4th position, race timer, best lap, speed readout with
  bar, and a minimap
- Off-track slowdown, a soft wall that pushes you back, WRONG WAY warnings,
  car-to-car collisions
- Countdown 3-2-1-GO, results table with totals and best laps, restart with R
- Synthesised WebAudio sound: engine hum, tyre skid, countdown and lap chimes
  (M to mute, P to pause)
- `?selftest=1&seed=7` runs the in-browser invariant checks; `?shot=<scene>`
  stages the four screenshots

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — Arrow keys or WASD to drive, Enter to start.

---

<sub>Entered on [make.fun](https://make.fun/?ref=b65xdgs3&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
