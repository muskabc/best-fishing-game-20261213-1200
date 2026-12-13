# Lanternwater

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/muskabc/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/muskabc/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**A dusk-lake fishing day. Fill the festival fund before the light goes.**

You fish from a lantern-lit dock on a mountain lake, above and below the
waterline at once: aim your cast with a predicted arc, charge the throw —
farther casts reach deeper water and bigger fish — then watch the bobber.
Nibbles tease; the big "!" is your moment. Hook fast for a perfect-hook
bonus, then reel against the line-tension meter: hold to wind in, ease off
when the fish surges, because a line in the red snaps and a slack line
lets the catch slip away.

Twelve original species live in Lanternwater, each with its own rarity,
size, weight and coin value, and its own taste in depth, hour and weather —
from humble dockside fry to the legendary Lantern King who only rises at
dusk. Rain wakes the lake up. The day runs 06:00 to 20:00 under a moving
sky, and every catch is counted in the HUD and written into your log.

## How to play

- **Aim** — move the mouse; the dotted arc predicts the landing spot.
- **Cast** — hold mouse / Space to charge, release to throw.
- **Hook** — click / Space the instant the "!" flashes.
- **Reel** — hold to wind in, release during a SURGE; keep tension out
  of the red and never let it go fully slack.
- **Shop** — spend coins at Marigold's Tackle Stall on rods, lines, bait
  and charms; better gear reaches deeper, stronger fish.
- **Log** — your catch log and species almanac: best weights, recent
  catches, and what the day was worth.
- **Pause** P / Esc · **Mute** M. Reach the 400-coin festival fund,
  then keep fishing into the next day.

## Running it

Static files, no build step, no network. Open `game/index.html` in a
desktop browser, or serve it:

```sh
node serve.ts        # then open http://localhost:8080/
```

Deterministic scenes for screenshots: `?shot=cover&seed=7`,
`?shot=bite&seed=7`, `?shot=shop&seed=7`, `?shot=catch&seed=7`.

## Layout

- `game/index.html` — the stage; everything else is vanilla JS + canvas.
- `game/src/main.js` — game logic, all canvas art, panels and HUD.
- `game/src/data.js` — species, tackle and tuning tables.
- `game/src/audio.js` — synthesised WebAudio sound; no audio files.
- `main.ts` — packs `game/` + `screenshots/` and builds the dossier.
- `serve.ts` — a tiny static server for local play.

All art is drawn procedurally on canvas and all sound is synthesised —
there are no external assets, fonts, or libraries.
