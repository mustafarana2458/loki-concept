import * as THREE from "three";
import { FACADE } from "./story";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** The green shopfront door with its brass lock, in lock units. */
export const DEPTH = 1.1;
/** K and I seen end-on are 1.0 tall and 0.15 thick; the slot clears them all round, the round part clears the shaft. */
const HOLE = { r: 0.3, half: 0.555, w: 0.125 };

function opening(grow = 0) {
  const r = HOLE.r + grow, w = HOLE.w + grow, h = HOLE.half + grow, a = Math.asin(w / r), c = 0.05 + grow * 0.5;
  const p = new THREE.Path();
  p.moveTo(w, r * Math.cos(a));
  p.lineTo(w, h - c);
  p.quadraticCurveTo(w, h, w - c, h);
  p.lineTo(-w + c, h);
  p.quadraticCurveTo(-w, h, -w, h - c);
  p.lineTo(-w, r * Math.cos(a));
  p.absarc(0, 0, r, Math.PI / 2 + a, (3 * Math.PI) / 2 - a, false);
  p.lineTo(-w, -h + c);
  p.quadraticCurveTo(-w, -h, -w + c, -h);
  p.lineTo(w - c, -h);
  p.quadraticCurveTo(w, -h, w, -h + c);
  p.lineTo(w, -r * Math.cos(a));
  p.absarc(0, 0, r, -Math.PI / 2 + a, Math.PI / 2 - a, false);
  return p;
}
function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w, h - r);
  s.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w + r, h);
  s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w, -h + r);
  s.absarc(-w + r, -h + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}
/** Plate with the opening cut through, from z0 back to z0 - d. */
function plate(outer: THREE.Shape, grow: number, z0: number, d: number, bevel: number) {
  const shape = outer.clone();
  shape.holes.push(opening(grow + bevel));
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 40 });
  g.translate(0, 0, z0 - d + bevel);
  const out = toCreasedNormals(g, 0.6);
  g.dispose();
  const p = out.attributes.position, n = out.attributes.normal, uv = out.attributes.uv, tan = new Float32Array(p.count * 4), t = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const flat = Math.abs(n.getZ(i)) > 0.95;
    if (flat) {
      n.setXYZ(i, 0, 0, Math.sign(n.getZ(i)));
      t.set(1, 0, 0);
    }
    else t.set(-n.getY(i), n.getX(i), 0).normalize();
    tan.set([t.x, t.y, 0, 1], i * 4);
    uv.setXY(i, flat ? p.getX(i) / 2.4 : (p.getX(i) + p.getY(i)) / 2.4, flat ? p.getY(i) / 0.5 : p.getZ(i) / 0.42);
  }
  out.setAttribute("tangent", new THREE.BufferAttribute(tan, 4));
  return out;
}


export function createLock(patina: THREE.Texture) {
  const outer = rounded(0.66, 1.02, 0.3);
  const face = mergeGeometries([plate(outer, 0, 0.09, 0.09, 0.014), plate(rounded(HOLE.w + 0.36, HOLE.half + 0.13, 0.3), 0, 0.135, 0.06, 0.016)])!;
    // body of the lock: stepped rings, so the thickness reads as real parts
  const body = mergeGeometries([
      plate(rounded(0.6, 0.9, 0.25), 0.05, 0.0, 0.3, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.012, -0.3, 0.1, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.05, -0.4, 0.42, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.0, -0.82, DEPTH - 0.82, 0.02),
    ])!;
    // three slabs with joints in the grooves: only the middle one has the opening, only the far one dissolves into the street
  const slab = (x0: number, x1: number, hole = false) => {
    const sh = new THREE.Shape([new THREE.Vector2(x0, -34), new THREE.Vector2(x1, -34), new THREE.Vector2(x1, 34), new THREE.Vector2(x0, 34)]);
    if (hole) sh.holes.push(opening(0.1));
    const g = new THREE.ExtrudeGeometry(sh, { depth: DEPTH - 0.04, bevelEnabled: false, curveSegments: 24 });
    g.translate(0, 0, -DEPTH + 0.02);
    return g;
  };
  const near = [slab(-FACADE.solid - 0.5, -1.9), slab(-1.9, 1.9, true), slab(1.9, 39.9)];
  const door = mergeGeometries(near)!, far = slab(-FACADE.end, -FACADE.solid - 0.5);
  near.forEach((g) => g.dispose());
  return { face, body, door, far, paint: createPaint(patina, false), farPaint: createPaint(patina, true) };
}

/** Satin green paint. The door fills the screen for a third of the story, so its light is a formula instead of a full material. */
function createPaint(patina: THREE.Texture, dissolve: boolean) {
  return new THREE.ShaderMaterial({
    transparent: dissolve,
    toneMapped: false,
    uniforms: { grain: { value: patina } },
    vertexShader: "varying vec3 vP, vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `
      varying vec3 vP, vV; uniform sampler2D grain;
      void main(){
        vec3 v = normalize(vV);
        float gap = abs(fract(vP.x / 1.9 + .5) - .5) * 1.9;                 // tongue-and-groove boards
        float seam = mix(mix(.42, .88, smoothstep(12., 34., -vP.x)), 1., smoothstep(0., .03 + fwidth(vP.x) * 1.5, gap));
        float brush = texture2D(grain, vec2(vP.x * .21, vP.y * .012)).r;
        // colours sampled from the approved still, already display-referred
        vec3 col = vec3(4., 33., 18.) + vec3(66., 24., 16.) * pow(max(v.x, 0.), 6.) + vec3(38., 20., 18.) * smoothstep(.05, .7, -v.x) + vec3(18., 12., 9.) * smoothstep(-.05, .42, -v.y);
        gl_FragColor = vec4(col / 255. * (.9 + .2 * brush) * seam, ${dissolve ? `smoothstep(${FACADE.end.toFixed(1)}, ${(FACADE.solid + 0.5).toFixed(1)}, -vP.x)` : "1."});
      }`,
  });
}
