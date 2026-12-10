# ArrowJong

A puzzle game that mixes mahjong-style tile matching with arrows. Written in TypeScript, it runs in any modern browser and works with no internet connection.

## How to play

- Tap a tile and it slides the way its arrow points until something stops it.
- If it runs into its twin, both tiles clear. Clear the whole board to win.
- If it runs into a different tile, it stops next to it.
- If nothing is in the way, it leaves the board and waits in the **tray**. Twins in the tray clear each other, but if every tray slot fills up, the round is over.
- **Stones** never move. **Locked** tiles can't be tapped until a tile next to them is cleared.
- Finish a level without undo or hints for 3 stars.

There are 180 levels in ten chapters. Levels 1 to 3 are guided tutorials, and every new idea is introduced with a short card when it first appears. Beat level 15 to open Endless mode.

| Levels | Chapter | New idea |
| --- | --- | --- |
| 1–15 | Bamboo Grove | The basics, then stones |
| 16–30 | Jade River | Dots tiles, a 4-slot tray, locked tiles |
| 31–45 | Lantern Market | Bamboo tiles |
| 46–60 | Dragon Gate | Character tiles, a 3-slot tray |
| 61–80 | The Crypt | **Shrouded tiles**: the face is hidden until a neighbour moves away. **Gold levels**: clear only the gilded tiles |
| 81–100 | The Siege | **Fire arrows**: a burning tile must be cleared before its fuse runs out. **Move limits** |
| 101–120 | The Bell Tower | **Weathervanes**: turn a quarter clockwise after every move |
| 121–140 | The Glass Cathedral | **Mirrors**: a tile that slides onto one turns a corner, arrow and all |
| 141–160 | The Sorcerer’s Spire | **Portals**: slide into one, come out of its twin |
| 161–180 | The Throne of Thorns | **Iron locks** take two clears, mixed with everything before |

Each of the last six chapters has its own backdrop, a breather level every five, gold and move-limit levels mixed in, and a named boss with a twist rule as its last level.

## High scores

**High scores** on the home screen shows the global top 10, ranked by total stars (most is 540). Players post with three initials; after that, new stars are sent after every win. The game itself stays fully offline; only the board needs a connection, and it says so when it can't reach the server.

The board is a Cloudflare Pages Function (`functions/api/scores.ts`) backed by the D1 database `arrowjong-scores` (binding `DB` in `wrangler.jsonc`, schema in `db/schema.sql`). Each device holds one line, stars never go down, initials must be three letters A to Z, and star totals above 540 are refused. Copies of the game hosted elsewhere, such as GitHub Pages, call the board at arrowjong.pages.dev.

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

Levels 1 to 60 are generated on the device as described below. Levels 61 to 180 are built the same way and then baked into `src/core/levels-baked.json` by `npx tsx scripts/bake-levels.ts`: each chapter's mechanics (`src/core/mechanics.ts`) are layered onto a base board one piece at a time, and a piece is kept only if the level's own solution still wins under the full rules. Mirrors and portals are kept only where the solution actually uses them. The chapter plan (rhythm of breathers, gold, move limits and bosses) lives in `src/core/campaign.ts`. A test fingerprints levels 1 to 60 so they can never change under saved progress.

#### Base boards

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

The game is hosted on Cloudflare Pages at arrowjong.pages.dev, which builds from Git on every push to `main` with build command `npm run build`. `wrangler.jsonc` is a Pages config: it points Pages at the `dist/` output folder. Each pull request also gets a preview link. Node 22 comes from `.nvmrc`.

### GitHub Pages

`.github/workflows/pages.yml` publishes the game on every push to `main`. Turn it on once under **Settings > Pages > Build and deployment > Source: GitHub Actions**.
