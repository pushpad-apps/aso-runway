# Aso Runway

A luxury fashion storefront staged as a live runway — models walk across a white editorial stage with real alpha transparency in every browser (Safari included), and clicking any look opens its individual pieces, studio product shots, size picker, body-type toggle, virtual try-on, and shareable cart runway.

- **Live full 20-look demo:** https://pushpad-design-aso-runway.pages.dev
- **Launch your own runway store without code on Pushpad:** https://pushpad.fun/design/aso-runway

---

## Features

- **WebGL Stacked-Alpha Runway (`script.js`)** — Single-context WebGL shader combines top-half RGB + bottom-half alpha mask MP4s for true transparency across Chrome, Safari, Firefox, and mobile (with automatic white-backed MP4 fallback).
- **Live Body-Type Toggle** — Switch between model body types (`Slim` / `Curvy`, `Athletic` / `Broad`) on the runway and in the edit drawer, updating the walking clip, model sizing metadata, and default piece sizes in real time.
- **360° Lookbook Mode (`lookbook.html`)** — Automatically focuses on looks that include a `spin360` clip, spinning them cleanly against a clear white studio backdrop alongside their pieces.
- **Model Sizing & Size Picker** — Displays model height and worn size on every look; shoppers pick clothing sizes (`S / M / L / XL / Custom`), EU shoe sizes, or `One size` in the edit drawer, lookbook, and cart.
- **Shareable Cart Runway (`?looks=...`)** — Shoppers can copy a curated runway link from their cart (`bag.html`) to replay only their selected looks on the runway stage.
- **Virtual Try-On ("Try this on me")** — Built-in photo upload modal + self-hosted Cloudflare Worker template (`worker/tryon-worker.js`) powered by Gemini (`gemini-3.1-flash-image`) with per-IP daily rate limiting.

## What’s in this repo

Zero frameworks, zero build step — pure static HTML, CSS, and vanilla JavaScript:

- `index.html` — The runway stage with depth-of-field queue, category/gender filters, body-type toggle, and slide-out pieces drawer.
- `lookbook.html` — Editorial 360° lookbook mode with side-by-side piece shelf.
- `bag.html` — Cart with size switching, delivery calculator, made-to-measure form, and "Share my runway" link generator.
- `script.js` — WebGL stacked-alpha video player, runway/lookbook procession engine, cart, and Virtual Try-On modal.
- `styles.css` — Responsive editorial layout (`Bodoni Moda` + `Jost`) with generous headroom for tall headwear / gele.
- `worker/tryon-worker.js` — Self-hosted Cloudflare Worker for Virtual Try-On.
- `assets/` — 4 sample looks (22 standalone studio pieces, stills, stacked-alpha walking clips, plus 2 live alternate body-type walking clips) so you can clone and run immediately.

## Run locally

Because the WebGL shader reads video frames, serve the folder over HTTP (not `file://`):

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.

## Enabling Virtual Try-On (Optional)

1. Get a Gemini API key from https://aistudio.google.com/apikey.
2. Deploy `worker/tryon-worker.js` to Cloudflare Workers and set `GEMINI_API_KEY` as a Worker secret (plus an optional `TRYON_RL` KV namespace for per-IP rate limiting).
3. Paste your deployed Worker `/tryon` URL into `tryOnUrl` in `assets/data.js`.

## Adding your own looks

1. Add each look’s files to `assets/looks/`:
   - `look-<id>.webp` — Transparent full-length still (with soft floor shadow)
   - `look-<id>-alpha.mp4` — Stacked-alpha walking clip (top half colour, bottom half grayscale alpha matte)
   - `look-<id>.mp4` — White-background MP4 fallback
   - Optional: `look-<id>-360-alpha.mp4` / `look-<id>-360.mp4` and `spin360: "assets/looks/look-<id>-360"` for 360° Lookbook mode
   - Optional: `variants` array for live Body-Type Toggle
2. Add standalone studio product photos to `assets/pieces/p-<id>-<index>.jpg` (optional — if omitted, `script.js` automatically falls back to cropping `look-<id>.webp` using `crop`).
3. Register the look, pieces, prices, model sizing, and figure bounding box (`meta`) in `assets/data.js`.

## Want the full 20-look template live in minutes?

You can remix and host **Aso Runway** directly on Pushpad:
https://pushpad.fun/design/aso-runway

## License

MIT — see [LICENSE](./LICENSE).
