# Puzzle Dad

A full-screen jigsaw with 13 photos and a 150-piece default. [Play the latest version](https://laluka.github.io/puzzledad/) or [see a finished puzzle](assets/screenshots/completed.webp).

![A puzzle in progress, with loose pieces surrounding a larger board and controls at the bottom](assets/screenshots/playing.webp)

| Mobile table | Finished puzzle |
| --- | --- |
| ![The puzzle table on a phone](assets/screenshots/mobile.webp) | ![A completed cat puzzle](assets/screenshots/completed.webp) |

## Playing

- Drag by any visible part of a piece. Matching sides snap together anywhere on the table, even outside the frame. Add more neighbors or join two groups, then drag any member to move the whole group. Progress counts the pieces once you place the upright group on the board.
- In shuffled orientation, neighbors must face the same way to join. Click a member or press **R** to rotate the group around that piece. The edge filter keeps a whole group visible if it contains an edge. Shuffle leaves joined groups intact.
- Tap a piece and then an empty destination to move it. With the keyboard, Tab to a piece, press Enter, move with the arrow keys (Shift for larger steps), and press Enter to drop. Escape cancels a drag or selection.
- Scroll the wheel over the table to zoom around the pointer, even while holding a piece. Drag empty space to pan when zoomed in. The fit button returns to the whole table.
- Open **Photo guide** to show the faint background, hide it, or pin a thumbnail in any corner. The thumbnail stays put during zoom and lets you pick up pieces underneath it. Toggle **Placement frame** separately to show or hide the outline and cut lines. The reference photo button still opens the full image.
- Open **New puzzle** to change the photo, piece count (24 to 1,000), shape, cut pattern, or orientation. Classic cuts use varied tab sizes, positions, and depths.
- Use the fullscreen button in the bottom bar to hide the interface and play on the whole screen. Tap the small cross in the bottom-right corner or press Escape to leave fullscreen. A gold outline marks hovered, focused, or selected pieces.
- Drop an image on the table to add it to the photo shelf and open the setup dialog. The browser saves the current puzzle, joined groups, positions, rotations, guide settings, results, and photos you add. The starter gallery is bundled with the site. Added photos stay in your browser.
- The bottom bar estimates your local finish time after three placements using your recent pace. Results show active time, pieces per second and minute, and the average, variance, and root-mean-square change of placement gaps.

## Run locally

From the repository root, run `python3 -m http.server` and open `http://localhost:8000`. GitHub Pages serves the static files from the root of `main`. The `.nojekyll` file disables Jekyll.

## Testing

The game needs no build or runtime dependencies. Use Node.js 20+ for the tests. Run `npm test` to check geometry, snapping, group rotation, save validation and tray layout. For the browser tests, keep the local server running and use the following commands in another terminal.

```sh
npm ci
npx playwright install firefox chromium
npm run test:browser
```

Pass a URL to exercise a deployment, for example `npm run test:browser -- https://laluka.github.io/puzzledad/`. The tests use isolated browser contexts with a repeatable puzzle.

The renderer caches the cut images on one canvas and draws stationary and moving pieces on separate layers. SVG paths handle input along the actual cut lines. Group members share a translation and a quarter-turn rotation relative to the solved photo.
