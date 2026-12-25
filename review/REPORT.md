# Crystal release — 049e7fd

Branch: `cursor/crystal-release-258a`
Source commit: `049e7fdba63955bcc8df0f73f32c18c7112dc2d4`
`cursor/crystal-258a` left at `bd71a9c7770ba0e8114d338973f24da26ed21df0`.

No source change. `CRYSTAL_ENABLED` is true, Crystal is in the Board picker, and a new player opens on 3D Day Marble.

## Build

- `dist/` files: 109 including `SHA256SUMS`
- `dist/` bytes: 9,434,444
- Main JS: `assets/index-BVY3DXFT.js`
- Main CSS: `assets/index-DMjcrOKa.css`
- Matches the earlier export of this commit.

## Checks

- Tests: 25 passed, plus piece renderer tests
- Lint: oxlint exit 0
- Build: `tsc -b && vite build` succeeded
- Phone size: 390×844, device scale 2

## Release checks

- Default White: pass
- Default Black: pass
- Top: pass
- Low: pass
- Selection: pass
- Last move: pass
- Check: pass
- Hint: pass
- Promotion: pass (`a8=Q+`, queen on the board)
- Capture: pass (`exd5`)
- Reflections after a move: pass
- Reflections after a capture: pass
- Smooth: pass
- WebKit default: pass
- Switching between Crystal and the other boards: pass
- Crystal files loaded only when chosen: pass
- Day Marble canvas matches release `e4b88ae` exactly
- Ebony and Ivory shows the same board and pieces as `e4b88ae`. The canvas is not bit-identical: 31,728 pixels differ by at most 6 levels, on the near ivory pieces.

The accepted look is unchanged: milky, see-through light pieces, and a pale low view. No blank canvas, page error, flicker, missing piece, wrong move, or wrong marker.

## Counts

Starting position, Crystal:

- High: 1,067,686 triangles, 39 draw calls
- Smooth: 1,067,686 triangles, 39 draw calls

An earlier report gave 893,774 triangles for this starting position. The meshes were not changed. These counts are `renderer.info` after a forced render of the live scene.
