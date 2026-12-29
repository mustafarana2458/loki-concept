# LOKI Coffee, unofficial concept

One scroll journey: hero, keyhole passage, cafe, drinks, desserts, workshops, movie nights, coffee cart, visit.

`npm run build && npm start`, then open `/`. Review pictures and scroll videos are in `review/final` (the first part also in `review/phase-1`).

Links for filming: `#hero #interior #drinks #desserts #workshops #movies #cart #visit`.

## How it works
- `lib/story.ts` is the timeline: scroll position in, camera, key, street and flash out. Everything else follows it.
- `components/Site.tsx` runs the page: loading, scrolling, sound, Menu, and the still version for reduced motion or no WebGL.
- `lib/timeline.ts` holds the times of everything after the cafe, in screens of scroll. `lib/journey.ts` loads, shows and drops each part; one file per scene in `lib/scenes`.
- Those scenes are ray-traced pictures moved as flat layers, so they need no WebGL. Drinks and desserts are cut from the brand's photos (`lib/menu.ts` has the names and lines).
- The street is layered images. The key, door and cafe are live 3D. Phones play pre-rendered frames after the click.

## Scripts
With the production site running:
- `node scripts/fps.mjs <url>` frame rate while scrolling
- `node scripts/checks.mjs <url>` controls, keyboard, refresh, resize, reduced motion, no WebGL (`webkit` for Safari's engine)
- `node scripts/cycles.mjs <url> <phone|desktop> 20 rest` crash test. Let it finish: on Windows, killing it with `timeout` looks like a page crash
- `node scripts/context.mjs <url>` loses the graphics context on purpose
- `node scripts/look.mjs <url> <desktop|mobile> <u,u,...>` pictures at any scroll position
- `node scripts/review.mjs <url> <desktop|mobile> <shots|video|fallback>` review images, videos, fallback pictures
- `node scripts/passage.mjs <url>` phone frames. Run it again, then rebuild, after changing the camera, lock or cafe
- `node scripts/bake_env.mjs <url>` reflection maps, `bake_key.mjs` key and lock pictures for the later locks

Artwork (Python; the 3D ones need `bpy`):
- `trace_logo.py` logo vector, `pen_path.py` loader line
- `build_street.py desktop 1440 32`, then `street_layers.py desktop` street layers (`mobile 600 32` for phones)
- `bake_all.sh 1 56` rebuilds and re-lights the cafe (set `PY`), `textures.py tex` material tiles, `build_plant.py` foreground plant
- `cutouts.py` drinks and desserts, `build_sets.py` cabinet and chest, `build_night.py` dark cafe, `build_cart.py` cart and its line art, `build_facade.py` shopfront from 9am to 2am; then `export_sets.py`
- `street_layers.py desktop calm` street without traffic
