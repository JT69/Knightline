# Knightline Chess

A single-player chess game that runs entirely in the browser. Play a full legal game against Stockfish, with Chess.com-style bots, clocks, hints, and a post-game review.

## Features

- Legal chess rules via `chess.js`: castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, 50-move rule, and insufficient material
- Stockfish 19 lite, single-threaded WASM in a Web Worker (no COOP/COEP headers)
- Curated bots from 400 to 2400, plus a custom Elo slider
- Challenge, Friendly, and Assisted play modes
- Time controls with clocks, increments, and timeout handling
- Hints, opening names, move replay, and a Stockfish game review with accuracy and an evaluation graph
- Board themes, synthesized move sounds, PGN/FEN import and export, and `localStorage` autosave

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

## Deploy

`vercel.json` marks the app as a Vite SPA and sets `Content-Type: application/wasm` for the Stockfish worker binary. Static files are served before the SPA rewrite, so `/stockfish/*.wasm` and `/assets/*` stay intact.

## Engine notes

Stockfish.js is GPL-3.0. The lite single-threaded build is served as static files and talks UCI over `postMessage`. Strength uses `UCI_LimitStrength` / `UCI_Elo` from 1320 upward, and Skill Level plus depth/movetime caps below that floor. Review accuracy uses the published Lichess win-percent curve.
