# ArrowJong

A puzzle game that mixes mahjong-style tile matching with arrows. Written in TypeScript, it runs in any modern browser and works with no internet connection.

## How to play

- Tap a tile and it slides the way its arrow points until something stops it.
- If it runs into its twin, both tiles clear. Clear the whole board to win.
- If it runs into a different tile, it stops next to it.
- If nothing is in the way, it leaves the board and waits in the **tray**. Twins in the tray clear each other, but if every tray slot fills up, the round is over.
- **Stones** never move. **Locked** tiles can't be tapped until a tile next to them is cleared.
- Finish a level without undo or hints for 3 stars.

There are 60 levels in four chapters (Bamboo Grove, Jade River, Lantern Market, Dragon Gate). Levels 1 to 3 are guided tutorials, and new ideas (stones, smaller trays, locked tiles, new tile suits) are introduced with a short card when they first appear. Beat level 15 to open Endless mode.

## Playing on iPhone or iPad

1. Open the hosted game in Safari (see GitHub Pages below).
2. Tap **Share**, then **Add to Home Screen**.
3. Launch it from the home screen. It runs full-screen, and after the first launch it works offline.

The build is also a single self-contained `index.html`, so it can be opened straight from disk on a computer.

## Development

```bash
npm install
npm run dev      # local dev server
npm test         # rules, level, solver and hint tests
npm run build    # writes dist/index.html (everything inlined) plus the offline service worker and icons
```

### How levels are made

Levels 4 to 60 are generated from fixed seeds, so they are the same on every device. The generator (`src/core/generator.ts`) builds each board **backwards** from an empty board: every step undoes one forward move (a pair meeting on the board, a tile leaving for the tray, or a tile sliding out of another tile's way). Playing those steps forward always clears the board, so every level is guaranteed winnable, and the tests replay every level's solution to prove it.

To set difficulty, several candidate boards are built for each level and each is played a few dozen times by a simulated casual player (`src/core/difficulty.ts`). The board whose win rate is closest to that level's target is kept, so the win rate falls steadily from about 100% at the start to about 25% by level 60.

Hints first try to continue the level's own solution from the current position, then run a solver, and if the position can't be won any more they tell the player how many moves to undo.

### Project layout

| Path | What it holds |
| --- | --- |
| `src/core/` | Game rules, level generator, solver, hints, level list (no DOM code) |
| `src/ui/` | Screens, tile art (drawn as SVG in code), synthesized sound effects, saved progress |
| `public/` | Service worker, web app manifest, icons |
| `tests/` | Vitest tests |
| `scripts/` | Level stats, difficulty simulation, icon rendering |

## Deploy

### Cloudflare Pages

Cloudflare builds from Git on every push to `main`: build command `npm run build`, deploy command `npx wrangler deploy`. `wrangler.jsonc` tells Wrangler to serve `dist/` as static assets, so it does not try to rewrite the Vite config. Node 22 comes from `.nvmrc`.

### GitHub Pages

`.github/workflows/pages.yml` publishes the game on every push to `main`. Turn it on once under **Settings > Pages > Build and deployment > Source: GitHub Actions**.
