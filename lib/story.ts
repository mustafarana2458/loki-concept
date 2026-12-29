import * as THREE from "three";
import { KEY_LENGTH } from "./keyGeometry";

/**
 * The whole scroll story as one pure function of progress (0 to 1).
 * Loader line, live 3D, street layers and pre-rendered phone frames all read from here.
 * Lock units: cap height of the key = 1, +z is the street, -z is the cafe.
 */
export const LOCK_SCALE = 0.113;
export const LOCK_AT = new THREE.Vector3(0, 1.42, 7.46);
export const TURN = [0.465, 0.545] as const;
export const CLICK = 0.55;
/** Middle of the flash: the key disappears here, and phones change from live 3D to frames. */
export const SWITCH = 0.582;
/** Scroll length in small viewport heights. */
export const SCREENS = 2.2;

const HERO_FOV = 30, HERO_Z = 9;
export const HERO_POSE = { pitch: -0.12, yaw: -0.26, roll: -0.012, up: 0.115 };
/** Hangs 4 degrees off vertical. */
const PORTRAIT = { pitch: -0.06, yaw: -0.24, roll: (-86 * Math.PI) / 180, up: 0.125 };

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ramp = (p: number, a: number, b: number) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Smooth monotone curve through [progress, ...values] marks: no overshoot, no stops between marks, still where two marks match. */
function track(marks: number[][]) {
  const n = marks.length, dims = marks[0].length - 1;
  const slopes = Array.from({ length: dims }, (_, d) => {
    const s = marks.slice(1).map((m, i) => (m[d + 1] - marks[i][d + 1]) / (m[0] - marks[i][0]));
    return marks.map((_, i) => {
      if (i === 0 || i === n - 1) return 0;
      const a = s[i - 1], b = s[i];
      if (a * b <= 0) return 0;
      const ha = marks[i][0] - marks[i - 1][0], hb = marks[i + 1][0] - marks[i][0], w1 = 2 * hb + ha, w2 = hb + 2 * ha;
      return (w1 + w2) / (w1 / a + w2 / b);
    });
  });
  return (p: number, out: number[]) => {
    let i = 0;
    while (i < n - 2 && p > marks[i + 1][0]) i++;
    const a = marks[i], b = marks[i + 1], h = b[0] - a[0], t = clamp((p - a[0]) / h), t2 = t * t, t3 = t2 * t;
    for (let d = 0; d < dims; d++)
      out[d] = (2 * t3 - 3 * t2 + 1) * a[d + 1] + (t3 - 2 * t2 + t) * h * slopes[d][i] + (3 * t2 - 2 * t3) * b[d + 1] + (t3 - t2) * h * slopes[d][i + 1];
    return out;
  };
}

/** w, h: stage in px (largest viewport). vis: smallest visible height in px, so phone address bars never move the layout. */
export type View = { w: number; h: number; vis: number };
type Mark = [p: number, pos: number[], look: number[], fov: number];
const cam = (m: Mark[]) =>
  m.map(([p, pos, look, fov]) => {
    const d = new THREE.Vector3().fromArray(look).sub(new THREE.Vector3().fromArray(pos)).normalize();
    return [p, ...pos, d.x, d.y, d.z, fov];
  });

/** Left end of the shopfront: it dissolves into the blurred street between these distances. */
export const FACADE = { end: 41, solid: 27 };
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const STREET_DIR = new THREE.Vector3(-1, 0, 0), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), ZERO = new THREE.Vector3();

export function createStory({ w, h, vis }: View) {
  const aspect = w / h, portrait = aspect < 0.8;
  const pose = portrait ? PORTRAIT : HERO_POSE;
  const visH = 2 * HERO_Z * Math.tan((HERO_FOV * Math.PI) / 360), visW = visH * aspect;
  const size = portrait ? (visH * (vis / h) * 0.55) / KEY_LENGTH : Math.min((visW * 0.6) / KEY_LENGTH, 1.3);
  const heroQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.roll));
  /** Key seen from the hero camera, in lock units. */
  const heroPos = new THREE.Vector3(0, (0.5 - (vis / h) * (0.5 - pose.up)) * visH, -HERO_Z).divideScalar(size);
  const D = -heroPos.z;
  // the shopfront runs beside the street; start far enough along it to be out of frame
  const Z0 = Math.tan((HERO_FOV * Math.PI) / 360) * aspect * (D + FACADE.end) * 1.03 + 0.4;
  const start: Mark = [0, [D, 0, Z0], [D - 1, 0, Z0], HERO_FOV];
  const camera = track(
    cam(
      portrait
        ? [
            start,
            [0.17, [9.2, 1.5, 9.0], [0, -0.15, 4.4], 40],
            [0.31, [3.1, 1.25, 5.6], [0.32, 0, 1.05], 47],
            [0.55, [2.75, 1.0, 4.9], [0.22, 0, 0.7], 46],
            [0.625, [2.75, 1.0, 4.9], [0.22, 0, 0.7], 46],
            [0.7, [0.34, 0.24, 2.0], [0, 0.1, -0.6], 60],
            [0.78, [0.02, 0.2, 0.02], [0, 0.06, -2], 80],
            [0.855, [0, 0.33, -0.42], [0, -0.06, -3], 72],
            [0.975, [0, -0.71, -20], [0, -1.68, -66], 34.5],
            [1, [0, -0.71, -20], [0, -1.68, -66], 34.5],
          ]
        : [
            start,
            [0.31, [4.1, 1.0, 5.6], [0.1, -0.05, 1.75], 36],
            [0.55, [3.5, 0.84, 4.9], [0.06, -0.02, 1.1], 35],
            [0.625, [3.5, 0.84, 4.9], [0.06, -0.02, 1.1], 35],
            [0.7, [0.34, 0.1, 2.0], [0, 0, -0.6], 48],
            [0.78, [0.02, 0.02, -0.06], [0, 0, -2], 62],
            [0.85, [0, 0.01, -0.6], [0, -0.2, -3], 48],
            [0.975, [0, 0, -10.27], [0, -1.35, -66], 33.5],
            [1, [0, 0, -10.27], [0, -1.35, -66], 33.5],
          ],
    ),
  );
  // the street picture covers the stage with a small margin; phones centre it on the visible part
  const native = portrait ? 390 / 844 : 1.6, tall = Math.max(1.09 * (2 * h - vis), (1.09 * w) / native);
  const street = { w: tall * native, h: tall };
  const travel = track([[0, Z0], [0.31, 3.35], [0.36, 2.98], [0.455, 1.45], [1, 1.45]]);

  const c: number[] = [], z: number[] = [], m = new THREE.Matrix4(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), turn = new THREE.Quaternion(), extra = new THREE.Quaternion(), e = new THREE.Euler();
  const out = {
    portrait,
    camPos: new THREE.Vector3(), camQuat: new THREE.Quaternion(), fov: HERO_FOV,
    keyPos: new THREE.Vector3(), keyQuat: new THREE.Quaternion(),
    /** Key pose without mouse or idle motion; reflections are placed from this, so small tilts make them slide. */
    keyRest: new THREE.Quaternion(),
    keyAlpha: 1, span: 0.27, flash: 0, city: 1, exposure: 1.3, inside: 0, lockSeen: false, roomSeen: false,
    street: { x: 0, y: 0, scale: 1, veil: 0, seen: true },
  };
  return {
    out, street,
    /** tilt: small extra pitch, yaw and lift for mouse and idle motion. */
    at(p: number, tilt = ZERO) {
      camera(p, c);
      out.camPos.set(c[0], c[1], c[2]);
      dir.set(c[3], c[4], c[5]).normalize();
      out.camQuat.setFromRotationMatrix(m.lookAt(ZERO, dir, UP));
      out.fov = c[6];
      // key: held in front of the camera at first, handed over to the lock's axis on the way
      const hand = portrait ? ramp(p, 0.015, 0.19) : ramp(p, 0.03, 0.31), free = 1 - ramp(p, 0.02, 0.24);
      travel(p, z);
      turn.setFromAxisAngle(X, ramp(p, TURN[0], TURN[1]) * (Math.PI / 2));
      out.keyRest.copy(out.camQuat).multiply(heroQuat).slerp(q.copy(FACING).multiply(turn), hand);
      out.keyPos.copy(heroPos).applyQuaternion(out.camQuat).add(out.camPos).lerp(v.set(0, 0, z[0]), hand);
      extra.setFromEuler(e.set(tilt.x * free, tilt.y * free, 0));
      // tilt around the camera's own axes
      out.keyQuat.copy(out.camQuat).multiply(extra).multiply(q.copy(out.camQuat).invert()).multiply(out.keyRest);
      out.keyPos.addScaledVector(v.copy(UP).applyQuaternion(out.camQuat), tilt.z * free);
      out.keyAlpha = 1 - ramp(p, SWITCH - 0.014, SWITCH - 0.003);
      out.span = (portrait ? 0.15 : 0.27) + (0.3 - (portrait ? 0.15 : 0.27)) * hand;
      out.flash = ramp(p, CLICK, SWITCH - 0.008) * (1 - ramp(p, SWITCH + 0.003, 0.623));
      out.city = (1 + 0.6 * ramp(p, 0.02, 0.1)) * (1 - ramp(p, 0.1, 0.24));
      out.exposure = 1.3 + 0.15 * ramp(p, 0.05, 0.3);
      out.inside = ramp(p, 0.62, 0.8);
      out.lockSeen = p > 0.004 && p < 0.93;
      out.roomSeen = p >= SWITCH - 0.002;
      // the street sits at infinity down the road
      dir.copy(STREET_DIR).applyQuaternion(q.copy(out.camQuat).invert());
      const f = h / 2 / Math.tan((out.fov * Math.PI) / 360), s = out.street;
      s.seen = -dir.z > 0.15 && p < 0.5;
      if (s.seen) {
        s.x = (dir.x / -dir.z) * f;
        s.y = clamp((-dir.y / -dir.z) * f, -0.03 * h, 0.03 * h);
        // never show the end of the picture before the shopfront covers it
        v.set(-FACADE.solid, 0, 0).sub(out.camPos).applyQuaternion(q);
        if (v.z < 0) s.x = Math.max(s.x, Math.min(0, Math.min((v.x / -v.z) * f + 0.06 * w, 0.52 * w) - street.w * 0.46));
        s.scale = Math.tan((HERO_FOV * Math.PI) / 360) / Math.tan((out.fov * Math.PI) / 360);
      }
      s.veil = 0.62 * ramp(p, 0.06, 0.3);
      return out;
    },
  };
}
export type Story = ReturnType<typeof createStory>;
