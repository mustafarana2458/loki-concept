# LOKI Coffee, unofficial concept

Phase 1, second stills checkpoint. `npm run build && npm start`, then open:

- `/stills/key` hero
- `/stills/enter`, `/stills/inside`, `/stills/glimpse` keyhole storyboard
- `/stills/interior` end frame

Review images are in `review/round-2`, with before and after sheets.

## Scripts
Python scripts that build 3D need Python with `bpy`.

- `scripts/trace_logo.py` fits the logo vector and writes `review/logo-trace.png`
- `scripts/bake_all.sh 1 56` rebuilds and re-lights the interior (set `PY`); `textures.py tex` makes the material tiles
- `scripts/build_street.py desktop 1440 32`, then `street_layers.py desktop` renders the street layers (`mobile 600 32` for phones)
- `scripts/build_plant.py` renders the foreground plant
- `node scripts/stills.mjs <url>` captures the stills, `scripts/compare.py` makes the before and after sheets
- `node scripts/fps.mjs <url>` measures frame rate
