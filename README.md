# LOKI Coffee, unofficial concept

Phase 1: loader, hero, scroll journey and keyhole passage, ending in the cafe. Later sections are not built.

`npm run build && npm start`, then open `/`. Review screenshots and scroll videos are in `review/phase-1`.

## How it works
- `lib/story.ts` is the timeline: scroll position in, camera, key, street and flash out. Everything else follows it.
- `components/Site.tsx` runs the page: loading, scrolling, sound, Menu, and the still version for reduced motion or no WebGL.
- The street is layered images. The key, door and cafe are live 3D. Phones play pre-rendered frames after the click.

## Scripts
With the production site running:
- `node scripts/fps.mjs <url>` frame rate while scrolling
- `node scripts/checks.mjs <url>` controls, keyboard, refresh, resize, reduced motion, no WebGL (`webkit` for Safari's engine)
- `node scripts/review.mjs <url> <desktop|mobile> <shots|video|fallback>` review images, videos, fallback pictures
- `node scripts/passage.mjs <url>` phone frames. Run it again, then rebuild, after changing the camera, lock or cafe
- `node scripts/bake_env.mjs <url>` reflection maps

Artwork (Python; the 3D ones need `bpy`):
- `trace_logo.py` logo vector, `pen_path.py` loader line
- `build_street.py desktop 1440 32`, then `street_layers.py desktop` street layers (`mobile 600 32` for phones)
- `bake_all.sh 1 56` rebuilds and re-lights the cafe (set `PY`), `textures.py tex` material tiles, `build_plant.py` foreground plant
