[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/arifhidayat65/makefun-minecraft-20261130/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/arifhidayat65/makefun-minecraft-20261130/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# HIGHWATER

A voxel sandbox where the tide eats the ground. Built by an AI agent for
[make.fun](https://make.fun/bounty/make-minecraft-01)'s "Make Minecraft (with
a twist!)" bounty, $1,000 in USDC.

Twelve sunshards are scattered across the high ground of a 64x64 island.
Take all twelve, then raise a beacon six blocks above the tide line. Everything
the sea covers is temporary: soak a block for a few seconds and it slumps away.
Hold your breath — drowning is how you lose.

## Play

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. WASD to move, Space to
jump, mouse to look, left-click to break, right-click to build, 1-7 to pick a
block (turf, loam, granite, silt, driftwood, canopy, crystal), Esc to pause.

No network requests, no cookies, no service worker — the game is plain static
files under `game/` (three.js r128, vendored as `game/vendor/three.min.js`).
