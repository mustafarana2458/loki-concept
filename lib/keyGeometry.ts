import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import logo from "./logo.json";

/** Logo units (cap height = 100) to world units. */
export const KEY_SCALE = 0.01;
export const KEY_LENGTH = logo.width * KEY_SCALE;
const DEPTH = 15;
const BEVEL = 1.7;

function shapes(d: string): THREE.Shape[] {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${d}"/></svg>`);
  return data.paths.flatMap((p) => SVGLoader.createShapes(p));
}

/** The exact logo silhouette, extruded. The bevel is cut inwards so the outline never grows. */
export function createKeyGeometry() {
  const { L, key, hole, I } = logo.paths;
  const parts = [L, key + hole, I].flatMap(shapes).map((s) => {
    const g = new THREE.ExtrudeGeometry(s, {
      depth: DEPTH - BEVEL * 2,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelOffset: -BEVEL,
      bevelSegments: 5,
      curveSegments: 40,
    });
    g.translate(0, 0, -(DEPTH - BEVEL * 2) / 2);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  // SVG y points down; a half turn about x keeps the winding correct.
  merged.rotateX(Math.PI);
  const out = toCreasedNormals(merged, 0.5);
  merged.dispose();
  // Brush direction is explicit: along the shaft on the faces, around the outline on bevels and sides.
  const pos = out.attributes.position, nor = out.attributes.normal, uv = out.attributes.uv;
  const tan = new Float32Array(pos.count * 4);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    const fz = n.crossVectors(b, c).normalize().z, flat = Math.abs(fz) > 0.999;
    for (let k = i; k < i + 3; k++) {
      if (flat) {
        nor.setXYZ(k, 0, 0, Math.sign(fz)); // faces stay perfectly flat, no bleed from the bevel
        t.set(1, 0, 0);
        uv.setXY(k, pos.getX(k) / 240, pos.getY(k) / 34);
      } else {
        t.set(-nor.getY(k), nor.getX(k), 0).normalize();
        uv.setXY(k, (pos.getX(k) + pos.getY(k)) / 240, pos.getZ(k) / 34);
      }
      tan.set([t.x, t.y, t.z, 1], k * 4);
    }
  }
  out.setAttribute("tangent", new THREE.BufferAttribute(tan, 4));
  out.scale(KEY_SCALE, KEY_SCALE, KEY_SCALE);
  return out;
}

/** Two short, dark rails set back behind the gaps L-O and K-I. */
export function createRailGeometry() {
  const rail = (x0: number, x1: number) => {
    const g = new THREE.BoxGeometry(x1 - x0, 4.5, 3);
    g.translate((x0 + x1) / 2, -41, -6);
    return g;
  };
  const out = mergeGeometries([rail(-226, -152), rail(214, 258)])!;
  out.scale(KEY_SCALE, KEY_SCALE, KEY_SCALE);
  return out;
}
