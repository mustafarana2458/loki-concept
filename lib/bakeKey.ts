import * as THREE from "three";
import { createKeyGeometry } from "./keyGeometry";
import { createLock } from "./lock";
import { DIST, KEY_BOX, KEY_FRAMES, SIDE, UP, settle } from "./keyBox";
import { ramp } from "./story";
import { aimSoftboxes, createBrass, createBrushedMaps, createLockBrass, createPatina, FINISH, lightLock } from "./studio";
import { envTexture } from "./textures";

/**
 * Only used by scripts/bake_key.mjs: the Phase 1 key and lock, same metal, as small see-through pictures for the later locks.
 * The camera looks straight at the wall but stands to one side, so flat things stay flat and the key still shows its length.
 */
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), X = new THREE.Vector3(1, 0, 0);
type Box = readonly [x0: number, x1: number, y0: number, y1: number];
export async function bakeKey(px: number) {
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.toneMapping = THREE.AgXToneMapping;
  gl.toneMappingExposure = 1.5;
  const env = await envTexture("studio"), maps = createBrushedMaps(), patina = createPatina(), lock = createLock(patina), scene = new THREE.Scene();
  const brass = createBrass(FINISH.key, env, maps, patina), plate = createLockBrass(FINISH.plate, env, maps, patina), bore = createLockBrass(FINISH.bore, env, maps, patina);
  const key = new THREE.Mesh(createKeyGeometry(), brass.mat), face = new THREE.Mesh(lock.face, plate.mat), body = new THREE.Mesh(lock.body, bore.mat);
  const screwMat = new THREE.MeshStandardMaterial({ color: "#94703a", metalness: 1, roughness: 0.38, envMap: env, envMapIntensity: 0.6 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.5), new THREE.MeshBasicMaterial({ color: "#0b0603" }));
  back.position.z = -0.9;
  const screws = [-0.82, 0.82].map((y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.03, 32), screwMat);
    m.position.set(0, y, 0.09);
    m.rotation.x = Math.PI / 2;
    return m;
  });
  const lamp = new THREE.PointLight("#ffe0b4", 0.5, 9, 1), sun = new THREE.DirectionalLight("#ffe2bd", 0.55);
  lamp.position.set(0, 0.3, -0.5);
  sun.position.set(3, 4, 5);
  scene.add(face, body, back, ...screws, key, lamp, sun);
  brass.uniforms.uBands.value.z = 0.08;
  brass.uniforms.uBands.value.w = 0.04;
  brass.mat.normalScale.setScalar(0.3);
  const shoot = (side: number, up: number, [x0, x1, y0, y1]: Box) => {
    const cam = new THREE.PerspectiveCamera(), n = 1 / DIST;
    cam.position.set(side, up, DIST);
    cam.near = 1;
    cam.far = 40;
    cam.projectionMatrix.makePerspective((x0 - side) * n, (x1 - side) * n, (y1 - up) * n, (y0 - up) * n, 1, 40);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    scene.updateMatrixWorld();
    aimSoftboxes(brass.uniforms, key.quaternion, cam.quaternion);
    aimSoftboxes(plate.uniforms, face.quaternion, cam.quaternion);
    lightLock(plate.uniforms, cam, lamp, sun);
    lightLock(bore.uniforms, cam, lamp, sun);
    gl.setSize(Math.round((x1 - x0) * px), Math.round((y1 - y0) * px), false);
    gl.render(scene, cam);
    return gl.domElement.toDataURL("image/png");
  };
  // an unseen wall hides the lock's body, as a real door would
  const wall = new THREE.Mesh(new THREE.RingGeometry(0.62, 30, 64), new THREE.MeshBasicMaterial({ colorWrite: false }));
  wall.renderOrder = -5;
  scene.add(wall);
  const out: Record<string, string> = {};
  key.visible = false;
  plate.uniforms.uShift.value = 0.45;
  out.plate = shoot(SIDE, UP, KEY_BOX.plate);
  // from here the lock only hides what is behind it
  key.visible = true;
  back.visible = false;
  screws.forEach((s) => (s.visible = false));
  [plate.mat, bore.mat].forEach((m) => (m.colorWrite = false));
  [face, body].forEach((m) => (m.renderOrder = -5));
  const turn = new THREE.Quaternion(), pose = (t: number) => {
    key.position.set(0, 0, 1.45 + 2.3 * (1 - ramp(t, 0, 0.58)));
    key.quaternion.copy(FACING).multiply(turn.setFromAxisAngle(X, ramp(t, 0.64, 1) * (Math.PI / 2)));
    brass.uniforms.uShift.value = 0.5 + 0.35 * t;
    brass.uniforms.uSpan.value = 0.3;
  };
  for (let i = 0; i < KEY_FRAMES; i++) {
    pose(i / (KEY_FRAMES - 1));
    out[`turn-${String(i).padStart(2, "0")}`] = shoot(SIDE, UP, KEY_BOX.turn);
  }
  [wall, face, body].forEach((m) => (m.visible = false));
  pose(1);
  const from = key.quaternion.clone(), to = new THREE.Quaternion();
  for (let i = 0; i < KEY_FRAMES; i++) {
    const t = i / (KEY_FRAMES - 1), s = settle(t);
    key.position.set(0, 0, s.z);
    key.quaternion.copy(from).slerp(to, s.e);
    brass.uniforms.uShift.value = 0.85 + 0.5 * t;
    brass.uniforms.uSpan.value = 0.3 - 0.03 * s.e;
    const [x0, x1, y0, y1] = KEY_BOX.settle;
    out[`settle-${String(i).padStart(2, "0")}`] = shoot(SIDE * (1 - s.e), UP * (1 - s.e), [x0 + s.x, x1 + s.x, y0 + s.y, y1 + s.y]);
  }
  gl.dispose();
  return out;
}
