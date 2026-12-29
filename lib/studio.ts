import * as THREE from "three";
import { seeded } from "./random";

/** Brushed-metal detail: long horizontal scratches as roughness + normal maps. */
export function createBrushedMaps(size = 512) {
  const h = new Float32Array(size * size);
  const rnd = seeded(7);
  for (let y = 0; y < size; y++) {
    const row = (rnd() - 0.5) * 0.7;
    for (let x = 0; x < size; x++) h[y * size + x] = row;
  }
  for (let k = 0; k < size * 9; k++) {
    const y = (rnd() * size) | 0, x0 = (rnd() * size) | 0, len = 80 + rnd() * 420, a = (rnd() - 0.5) * 0.9;
    for (let i = 0; i < len; i++) h[y * size + ((x0 + i) % size)] += a * Math.sin((Math.PI * i) / len);
  }
  const rough = new Uint8Array(size * size * 4), norm = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x, dy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
      const r = THREE.MathUtils.clamp(205 + h[i] * 15, 150, 255);
      rough.set([255, r, 255, 255], i * 4);
      const ny = -dy * 0.03, l = Math.hypot(ny, 1);
      norm.set([128, 128 + (ny / l) * 127, 128 + (1 / l) * 127, 255], i * 4);
    }
  const tex = (d: Uint8Array) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { roughnessMap: tex(rough), normalMap: tex(norm) };
}

export type KeyPose = { pitch: number; yaw: number; roll: number };

/** Directions the front faces reflect, for a pose seen from `view`. */
export function reflectionFrame(pose: KeyPose, view = new THREE.Vector3(0, 0, 1)) {
  const e = new THREE.Euler(pose.pitch, pose.yaw, pose.roll), n = new THREE.Vector3(0, 0, 1).applyEuler(e);
  const face = n.clone().multiplyScalar(2 * n.dot(view)).sub(view).normalize();
  const along = new THREE.Vector3(1, 0, 0).applyEuler(e);
  along.addScaledVector(face, -along.dot(face)).normalize();
  return { face, along, across: new THREE.Vector3().crossVectors(face, along) };
}

/**
 * Product-photography set, built around the direction the front faces actually reflect:
 * a low fill in front, and panels that feed the chamfer on each side. The long softboxes that
 * sweep across the faces are evaluated in the brass shader, where they stay crisp.
 */
export function createStudioEnv(gl: THREE.WebGLRenderer, pose: KeyPose, view = new THREE.Vector3(0, 0, 1)) {
  const set = new THREE.Scene();
  const trash: { dispose(): void }[] = [];
  const { face, across } = reflectionFrame(pose, view);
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
  const rt = pm.fromScene(set, 0.006);
  pm.dispose();
  trash.forEach((t) => t.dispose());
  return rt;
}

const NOISE = /* glsl */ `
float kh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float kn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

/** Aged brushed brass. `city` adds passing amber and red street light on edges that face the road. */
export function createBrass(envMap: THREE.Texture, maps: ReturnType<typeof createBrushedMaps>, frame: ReturnType<typeof reflectionFrame>, span: number, city: number) {
  const uniforms = {
    uTime: { value: 0 },
    uCity: { value: city },
    uFace: { value: frame.face },
    uAlong: { value: frame.along },
    uAcross: { value: frame.across },
    uSpan: { value: span },
  };
  const mat = new THREE.MeshStandardMaterial({
    color: "#bd9048",
    metalness: 1,
    roughness: 0.27,
    ...maps,
    normalScale: new THREE.Vector2(0.55, 0.55),
    envMap,
    envMapIntensity: 1,
  });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvKp = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vKp; uniform float uTime; uniform float uCity; uniform vec3 uFace, uAlong, uAcross; uniform float uSpan;${NOISE}\nfloat softbox(float s, float c, float w){ return 1. - smoothstep(w - .045, w + .075, abs(s - c)); }`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float age = kn(vKp * 5.) * .45 + kn(vKp * 17.) * .33 + kn(vKp * 60.) * .22;
        diffuseColor.rgb *= mix(vec3(1.04), vec3(.80, .77, .70), smoothstep(.4, .8, age));`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= mix(.88, 1.3, smoothstep(.35, .75, age));")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        // hand-finished faces are never optically flat
        #ifdef USE_TANGENT
        normal = normalize(normal + vTangent * (kn(vKp * vec3(2.3, 3.1, 1.) + 7.) - .5) * .06 + vBitangent * (kn(vKp * vec3(1.7, 3.7, 1.) + 19.) - .5) * .06);
        #endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec3 rr = reflect(-normalize(vViewPosition), normal);
        vec3 rw = inverseTransformDirection(rr, viewMatrix);
        float rf = dot(rw, uFace);
        if (rf > .5) {
          // long, slightly leaning softboxes; brushing breaks up their edges
          float bs = (dot(rw, uAlong) + dot(rw, uAcross) * .8) / rf / uSpan + (roughnessFactor / roughness - 1.) * .10;
          float L = softbox(bs, -.90, .075) * .95 + softbox(bs, -.52, .10) * 1.05 + softbox(bs, -.10, .11) * .95
                  + softbox(bs, .34, .09) * .9 + softbox(bs, .72, .085) * 1.05 + softbox(bs, 1.04, .07) * .95;
          float lid = smoothstep(.5, .9, rf);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .92, .76) * (L * 1.12 + .03) * lid;
        }
        if (uCity > 0.) {
          float px = -vViewPosition.x, down = smoothstep(-.05, -.95, rr.y);
          vec3 passing = vec3(0.);
          for (int i = 0; i < 5; i++) {
            float fi = float(i), dir = mod(fi, 2.) < .5 ? 1. : -1.;
            float x = (fract(fi * .371 + uTime * (.030 + .011 * fi) * dir) - .5) * 8.;
            float w = .30 + .14 * mod(fi * 1.7, 2.);
            passing += (dir > 0. ? vec3(1., .13, .035) : vec3(1., .56, .17)) * exp(-pow((px - x) / w, 2.));
          }
          totalEmissiveRadiance += uCity * passing * (down * 2.6 + .16 * smoothstep(.35, -.35, rr.y));
        }`,
      );
  };
  return { mat, uniforms };
}
