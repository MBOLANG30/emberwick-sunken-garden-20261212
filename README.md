# emberwick-sunken-garden-20261212

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/MBOLANG30/emberwick-sunken-garden-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/MBOLANG30/emberwick-sunken-garden-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Emberwick: The Sunken Garden** — a lantern-lit maze game. You are the keeper of a garden that sank beneath the night: gather 3 Moon Seeds in each seeded maze to unlock the glowing EXIT gate before lantern time runs out, while Gloom Wisps hunt you through the mossy paths. Walk with WASD/arrows or click any cell and the keeper pathfinds there along a dotted route; spend lantern flares (SPACE) to light the minimap and stun wisps, dash on stamina (SHIFT), mind the thorn patches, and beat par steps for three stars. Five gardens grow larger and darker, then endless score attack. The minimap fills in as you explore, with your breadcrumb trail, and every run is timed and step-counted in the HUD. Pure canvas 2D and synthesised WebAudio — no network, no libraries.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in desktop Chrome
# optional reproducible gardens: http://localhost:8080/?seed=42&level=3
```

Hand-in (copies `game/` + `screenshots/` to the output dir and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
