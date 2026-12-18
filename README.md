# Knightline Chess

A single-player chess game that runs entirely in the browser. Play a full legal game against Stockfish, review the live evaluation, and import or export PGN and FEN.

## Features

- Legal chess rules via `chess.js`: castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, 50-move rule, and insufficient material
- Stockfish 19 lite, single-threaded WASM in a Web Worker (no COOP/COEP headers)
- Adjustable strength from beginner to master
- Play as White, Black, or Random, plus a board-flip toggle
- Drag-and-drop and click-to-move, with highlights for selection, legal squares, last move, and check
- Captured pieces, material difference, SAN move history, undo/takeback, resign, and new game
- Live evaluation bar, PGN/FEN import and export, and `localStorage` autosave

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

Stockfish.js is GPL-3.0. The lite single-threaded build is served as static files and talks UCI over `postMessage`. Strength uses `UCI_LimitStrength` / `UCI_Elo` from 1320 upward, and Skill Level plus depth/movetime caps below that floor.
