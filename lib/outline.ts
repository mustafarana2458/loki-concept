import * as THREE from "three";
import pen from "./pen.json";
import { KEY_SCALE } from "./keyGeometry";
import type { Story, View } from "./story";

const DEPTH = 0.06; // outer edge of the front chamfer

/** One pen stroke round every edge of the real logo (scripts/pen_path.py), placed
 * exactly where the 3D key stands at rest, in stage pixels. */
export function projectOutline(story: Story, { w, h }: View) {
  const f = story.at(0), cam = new THREE.PerspectiveCamera(f.fov, w / h, 0.1, 100), v = new THREE.Vector3();
  cam.position.copy(f.camPos);
  cam.quaternion.copy(f.camQuat);
  cam.updateMatrixWorld();
  let total = 0;
  const segs = pen.map(({ pts, hop }) => {
    let len = 0, px = 0, py = 0;
    let d = "";
    for (let n = 0; n < pts.length; n += 2) {
      v.set(pts[n] * KEY_SCALE, -pts[n + 1] * KEY_SCALE, DEPTH).applyQuaternion(f.keyQuat).add(f.keyPos).project(cam);
      const X = ((v.x + 1) / 2) * w, Y = ((1 - v.y) / 2) * h;
      if (n) len += Math.hypot(X - px, Y - py);
      [px, py] = [X, Y];
      d += `${n ? "L" : "M"}${X.toFixed(2)} ${Y.toFixed(2)}`;
    }
    const s = { d, len, hop, at: total };
    total += len;
    return s;
  });
  return { segs, total };
}
