import * as THREE from "three";
import { HERO_POSE } from "./story";
import { ENV_RANGE } from "./textures";

/**
 * Only used by scripts/bake_env.mjs. Both reflection maps never change, so visitors download them
 * ready made instead of spending a second of shader work on them.
 */
type KeyPose = { pitch: number; yaw: number; roll: number };
const FRONT = new THREE.Vector3(0, 0, 1);

/**
 * Product-photography set, built around the direction the front faces actually reflect:
 * a low fill in front, and panels that feed the chamfer on each side. The long softboxes that
 * sweep across the faces are evaluated in the brass shader, where they stay crisp.
 */
function studioEnv(gl: THREE.WebGLRenderer, pose: KeyPose) {
  const set = new THREE.Scene();
  const trash: { dispose(): void }[] = [];
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.roll));
  const front = FRONT.clone().applyQuaternion(turn), face = front.clone().multiplyScalar(2 * front.z).sub(FRONT).normalize();
  const along = new THREE.Vector3(1, 0, 0).applyQuaternion(turn), across = new THREE.Vector3().crossVectors(face, along.addScaledVector(face, -along.dot(face)).normalize());
  const panel = (w: number, h: number, pos: THREE.Vector3, up: THREE.Vector3, color: string, power: number, edge = 0.25) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, e: { value: edge } },
      vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v;uniform vec3 c;uniform float e;void main(){vec2 d=smoothstep(vec2(0.),vec2(e),v)*smoothstep(vec2(0.),vec2(e),1.-v);gl_FragColor=vec4(c*d.x*d.y,1.);}",
    });
    const p = new THREE.Mesh(g, m);
    p.position.copy(pos);
    p.up.copy(up);
    p.lookAt(0, 0, 0);
    set.add(p);
    trash.push(g, m);
  };
  const g = new THREE.SphereGeometry(20, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec3 p;void main(){vec3 a=vec3(.018,.028,.025),b=vec3(.075,.062,.044);gl_FragColor=vec4(mix(a,b,smoothstep(-.7,.9,p.y)),1.);}",
  });
  set.add(new THREE.Mesh(g, m));
  trash.push(g, m);
  panel(12, 7, face.clone().multiplyScalar(10).addScaledVector(across, 2), across, "#fff0da", 0.34, 0.4);
  // what the chamfers and sides see
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), Z = V(0, 0, 1);
  panel(18, 5, V(0, 9, 1.5), Z, "#fff0d8", 7);
  panel(4, 14, V(-9.5, 1, 1), Y, "#ffdca6", 5);
  panel(4, 14, V(9.5, 0, 0), Y, "#ffc27a", 3);
  panel(18, 4, V(0, -9, 2), Z, "#ff9a4c", 1.5);
  panel(14, 14, V(5, 0, -11), Y, "#c98a4a", 0.5);
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(set, 0.006, 0.1, 100, { size: 128 });
  pm.dispose();
  trash.forEach((t) => t.dispose());
  return rt;
}

/** 8 bit, square-root encoded; the top row of the sheet comes first. */
function sheet(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget) {
  const { width: w, height: h } = rt, half = new Uint16Array(w * h * 4), c = document.createElement("canvas");
  gl.readRenderTargetPixels(rt, 0, 0, w, h, half);
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!, out = g.createImageData(w, h);
  for (let i = 0; i < half.length; i++) out.data[i] = i % 4 === 3 ? 255 : Math.round(Math.sqrt(Math.min(1, Math.max(0, THREE.DataUtils.fromHalfFloat(half[i])) / ENV_RANGE)) * 255);
  g.putImageData(out, 0, 0);
  return c.toDataURL("image/png");
}
export function bakeEnvs(gl: THREE.WebGLRenderer, room: THREE.Object3D) {
  const tone = gl.toneMapping;
  const studio = sheet(gl, studioEnv(gl, HERO_POSE));
  const probe = new THREE.Scene(), parent = room.parent, seen = room.visible;
  probe.background = new THREE.Color(0.05, 0.03, 0.016);
  // from just above the tables, matte look only
  const swaps: [THREE.Mesh, THREE.Material][] = [];
  room.visible = true;
  room.traverse((o) => {
    const m = o as THREE.Mesh, s = m.material as THREE.MeshStandardMaterial;
    if (m.isMesh && s.isMeshStandardMaterial) {
      swaps.push([m, s]);
      m.material = new THREE.MeshBasicMaterial({ map: s.map, color: s.color, lightMap: s.lightMap, lightMapIntensity: s.lightMapIntensity });
    }
  });
  probe.add(room);
  const pm = new THREE.PMREMGenerator(gl), rt = pm.fromScene(probe, 0, 0.05, 30, { size: 128, position: new THREE.Vector3(0, 1.1, 2.6) });
  parent?.add(room);
  room.visible = seen;
  swaps.forEach(([m, s]) => (m.material = s));
  gl.toneMapping = tone;
  return { studio, room: sheet(gl, rt) };
}
