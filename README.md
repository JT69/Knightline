# Knightline

Knightline is a browser chess app: play against Stockfish bots, or online with friends. It includes clocks, hints, board and piece themes (flat and 3D), post-game review, live rooms, and account history.

**Live:** [https://knightline-one.vercel.app](https://knightline-one.vercel.app)

## Features

- Legal chess rules via `chess.js`: castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, 50-move rule, and insufficient material
- Stockfish 19 lite, single-threaded WASM in a Web Worker (no COOP/COEP headers)
- Curated bots from 400 to 2400, plus a custom Elo slider
- Challenge, Friendly, and Assisted play modes
- Online play with live rooms, presence, and account history (Supabase)
- Time controls with clocks, increments, and timeout handling
- Hints, opening names, move replay, and a Stockfish game review with accuracy and an evaluation graph
- Board themes (including 3D marble / jade / ebony / crystal looks), synthesized move sounds, PGN/FEN import and export, and `localStorage` autosave

## Run locally

```bash
npm install
npm run dev
```

The install step copies the Stockfish worker files into `public/stockfish/`.

## Production build

```bash
npm run build
npm run preview
```

## Deploy notes

`vercel.json` marks the app as a Vite SPA and sets `Content-Type: application/wasm` for the Stockfish worker binary. Static files are served before the SPA rewrite, so `/stockfish/*.wasm` and `/assets/*` stay intact.

## Licences

Knightline includes Stockfish, which is licensed under the **GNU General Public License v3.0**. See [`LICENSE`](LICENSE) (GPL-3.0) and the in-app page at `/legal`.

### Stockfish

Stockfish is copyright the Stockfish developers and contributors (GPL-3.0). Source: [github.com/official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish). The lite single-threaded build is served as static worker files and talks UCI over `postMessage`.

### Piece sets

- **classic, line, bold, flat** — original Knightline artwork (see `public/pieces/LICENSE.txt`)
- **Traditional** — Staunton SVGs by Colin M.L. Burnett, used under the BSD licence (see `public/pieces/traditional/LICENSE.txt`)

### Boards and 3D assets

Flat board textures are original Knightline artwork. Day Marble uses the Poly Haven chess set by Riley Queen and the Qwantani Noon sky (CC0), plus ambientCG marble maps (CC0). Green Jade recolours those maps. See `public/boards/LICENSE.txt`, `public/marble/LICENSE.txt`, and `public/jade/LICENSE.txt`.
