#!/bin/bash
# usage: PY=<python with bpy> bash scripts/bake_all.sh <scale> <spp>
cd "$(dirname "$0")/.."; export THREADS=${T:-4} SCALE=$1
for a in "wall $2" "floor $2" "bench $2" "furniture $2 dim $(($2*3))"; do "$PY" -W ignore scripts/build_interior.py bake $a 2>&1 | grep -E "BAKED|Error" & done
"$PY" -W ignore scripts/build_interior.py export 2>&1 | grep -E "TRIS|Error" & wait
npx --yes @gltf-transform/cli meshopt .cache/interior.glb public/interior/interior.glb | tail -2
for a in wall floor bench dim furniture; do "$PY" scripts/textures.py lm $a & done; wait
"$PY" -c "import json;json.dump({a:json.load(open(f'.cache/range_{a}.json'))[a] for a in ('wall','floor','bench','dim','furniture')},open('lib/interior.json','w'))"
