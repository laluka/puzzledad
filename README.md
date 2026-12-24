# Puzzle Dad

A full-screen jigsaw with 29 built-in images and a 150-piece default. [Play the latest version](https://laluka.github.io/puzzledad/) or [see a finished puzzle](assets/screenshots/completed.webp).

![A puzzle in progress, with four pieces joined above the cat and controls at the bottom](assets/screenshots/playing.webp)

| Mobile table | Finished puzzle |
| --- | --- |
| ![The puzzle table on a phone](assets/screenshots/mobile.webp) | ![A completed cat puzzle](assets/screenshots/completed.webp) |

## Playing

- Left-click a piece to pick it up, move the mouse without holding the button, then left-click again to drop. You can also drag and release. The crosshair stays visible while you carry, rotate, zoom or pan. Matching sides snap together anywhere on the table, even outside the frame. Add more neighbors or join two groups, then drag any member to move the whole group. Progress counts the pieces once you place the upright group on the board.
- Right-click a piece or press **R** while holding it to turn it clockwise by 90°. This also works for a whole group. Pieces can start upright or shuffled. Neighbors must face the same way to join. The edge filter keeps a whole group visible if it contains an edge. Shuffle leaves joined groups intact.
- On touchscreens, drag to move a piece. Tap to rotate in shuffled mode, or tap a piece and its destination in upright mode. With the keyboard, Tab to a piece, press Enter, move with the arrow keys (Shift for larger steps), and press Enter to drop. Escape cancels a drag or selection.
- Scroll the wheel over the table to zoom around the pointer, even while holding a piece. Pinch with two fingers on a touchscreen. Drag empty space to pan when zoomed in. The fit button returns to the whole table.
- Open **Photo guide** to show the faint background, hide it, or pin a thumbnail in any corner. The trays leave room for the thumbnail at fit. The thumbnail stays put during zoom and lets you pick up pieces underneath it. Toggle **Placement frame** separately to show or hide the outline and cut lines. Your guide and frame choices carry over to new puzzles. The reference photo button opens the full image.
- Open **New puzzle** to change the photo, piece count (24 to 1,000), shape, cut pattern, or orientation. Classic cuts use varied tab sizes, positions, and depths.
- Use the fullscreen button in the bottom bar to hide the interface and play on the whole screen. Tap the small cross in the bottom-right corner or press Escape to leave fullscreen. A thin gold outline marks hovered, focused, or selected pieces at any zoom level.
- Drop an image on the table to add it to the photo shelf and open the setup dialog. The browser saves the current puzzle, joined groups, positions, rotations, guide settings, results, and photos you add. The starter gallery is bundled with the site. Added photos stay in your browser.
- The bottom bar estimates your local finish time after three placements using your recent pace. Results show active time, pieces per second and minute, and the average, variance, and root-mean-square change of placement gaps.

## Image bank

Open **New puzzle → HD image bank** to choose from 12 photographs and four works of art. Click the preview to enlarge it. If the full image fails to load, choose **Retry photo** or pick another image. Your current puzzle stays saved until you start a new one. **Photo shelf** holds the 13 original photos and your local uploads.

![HD image bank showing all 16 thumbnails and a preview of Neuschwanstein Castle](assets/screenshots/image-bank.webp)

The 16 images in the HD bank are [CC0](https://creativecommons.org/publicdomain/zero/1.0/) selections from [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Featured_photographs_in_the_public_domain) and [The Met Open Access](https://www.metmuseum.org/hubs/open-access). Each is cropped to 1920 × 1080 and bundled as WebP with a separate 320 × 180 thumbnail. The creator link in the picker opens the original source record. [The image catalog](photos.mjs) also lists each credit and source ID. The CC0 designation applies only to the HD bank.

## Run locally

From the repository root, run `python3 -m http.server` and open `http://localhost:8000`. GitHub Pages serves the static files from the root of `main`. The `.nojekyll` file disables Jekyll.

## Testing

The game needs no build or runtime dependencies. Use Node.js 20+ for the tests. Run `npm test` to check geometry, snapping, group rotation, save validation and tray layout. For the browser tests, keep the local server running and use the following commands in another terminal.

```sh
npm ci
npx playwright install firefox chromium
npm run test:browser
```

Pass a URL to exercise a deployment, for example `npm run test:browser -- https://laluka.github.io/puzzledad/`. The tests use isolated browser contexts with repeatable puzzles. They exercise the crosshair and highlight, overlapping hits, wheel zoom, dragging, touch, keyboard controls, joining, rotation, restoring progress, finishing a group and the guide options. They also decode every HD image and thumbnail and check the picker, preview and saved image selection.

Run `node tests/firefox.mjs` with the same optional URL to time 12 animation frames of wheel zoom on seeded 150- and 1,000-piece boards. Compare builds on the same machine. The test verifies zoom in and out and reports headless timings, which depend on the display and browser.

The renderer caches the cut images on one canvas and draws stationary and moving pieces on separate layers. SVG paths handle input along the actual cut lines. Group members share a translation and a quarter-turn rotation relative to the solved photo.
