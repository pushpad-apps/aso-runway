# Aso Runway

A luxury fashion storefront staged as a live runway — models walk across a white editorial stage with real alpha transparency in every browser (Safari included), and clicking any look opens its individual pieces, studio product shots, and cart.

- **Live full 20-look demo:** https://pushpad-design-aso-runway.pages.dev
- **Launch your own runway store without code on Pushpad:** https://pushpad.fun/design/aso-runway

---

## What’s in this repo

Zero frameworks, zero build step — pure static HTML, CSS, and vanilla JavaScript:

- `index.html` — The runway stage with depth-of-field queue, category/gender filters, and slide-out pieces drawer.
- `lookbook.html` — Editorial lookbook mode with side-by-side piece shelf.
- `bag.html` — Cart, delivery calculator, and made-to-measure form.
- `script.js` — Single-context **WebGL stacked-alpha video player** (top half = RGB colour, bottom half = alpha mask) so walking models overlap cleanly with true transparency across Chrome, Safari, Firefox, and mobile — with automatic fallback to white-backed MP4s when WebGL is unavailable.
- `styles.css` — Responsive editorial layout (`Bodoni Moda` + `Jost`).
- `assets/` — 4 sample looks (22 standalone studio pieces, stills, and stacked-alpha walking clips) so you can clone and run immediately.

## Run locally

Because the WebGL shader reads video frames, serve the folder over HTTP (not `file://`):

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.

## Adding your own looks

1. Add each look’s files to `assets/looks/`:
   - `look-<id>.webp` — Transparent full-length still (with soft floor shadow)
   - `look-<id>-alpha.mp4` — Stacked-alpha walking clip (top half colour, bottom half grayscale alpha matte)
   - `look-<id>.mp4` — White-background MP4 fallback
2. Add standalone studio product photos to `assets/pieces/p-<id>-<index>.jpg` (optional — if omitted, `script.js` automatically falls back to cropping `look-<id>.webp` using `crop`).
3. Register the look, pieces, prices, and figure bounding box (`meta`) in `assets/data.js`.

## Want the full 20-look template live in minutes?

You can remix and host **Aso Runway** directly on Pushpad:
https://pushpad.fun/design/aso-runway

## License

MIT — see [LICENSE](./LICENSE).
