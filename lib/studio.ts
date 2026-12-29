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

/** Tiled cloud noise for patina (r) and hand-finished waviness (g, b). One lookup instead of forty hashes per pixel. */
export function createPatina(size = 512) {
  const rnd = seeded(23), d = new Uint8Array(size * size * 4);
  const layer = (n: number) => {
    const g = Float32Array.from({ length: n * n }, rnd);
    return (x: number, y: number) => {
      const u = (x / size) * n, v = (y / size) * n, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const at = (k: number, l: number) => g[(l % n) * n + (k % n)];
      return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
    };
  };
  const big = layer(20), mid = layer(68), fine = layer(230), wa = layer(9), wb = layer(8);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) d.set([(big(x, y) * 0.45 + mid(x, y) * 0.33 + fine(x, y) * 0.22) * 255, wa(x, y) * 255, wb(x, y) * 255, 255], (y * size + x) * 4);
  const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const FRONT = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), rel = new THREE.Quaternion();

/** Directions the front faces reflect, seen by the camera and in camera space. The studio travels with the camera. */
export function aimSoftboxes(u: BrassUniforms, part: THREE.Quaternion, camera: THREE.Quaternion) {
  rel.copy(camera).invert().multiply(part);
  n.copy(FRONT).applyQuaternion(rel);
  const face = u.uFace.value.copy(n).multiplyScalar(2 * n.z).sub(FRONT).normalize();
  const along = u.uAlong.value.set(1, 0, 0).applyQuaternion(rel);
  along.addScaledVector(face, -along.dot(face)).normalize();
  u.uAcross.value.crossVectors(face, along);
}

type Finish = {
  color: string;
  /** strength of the long softboxes, and the even light between them */
  bands: number; fill: number;
  /** 0 = crisp softbox edges, 1 = very soft */
  soft: number;
  /** hand-finished waviness, and how far the brushing breaks up the edges */
  wave: number; streak: number;
  env: number;
};
const uniformsFor = (f: Finish, patina: THREE.Texture) => ({
  uTime: { value: 0 }, uCity: { value: 0 }, uSpan: { value: 0.27 }, uShift: { value: 0 }, uPatina: { value: patina },
  uFace: { value: new THREE.Vector3(0, 0, 1) }, uAlong: { value: new THREE.Vector3(1, 0, 0) }, uAcross: { value: new THREE.Vector3(0, 1, 0) },
  uBands: { value: new THREE.Vector4(f.bands, f.fill, 0.045 + f.soft * 0.16, f.streak) }, uWave: { value: f.wave },
});
export type BrassUniforms = ReturnType<typeof uniformsFor>;

/** Finishes: the key as approved, a calmer plate, and the shaded metal inside the lock. */
export const FINISH = {
  key: { color: "#bd9048", bands: 1.12, fill: 0.03, soft: 0, wave: 0.06, streak: 0.1, env: 1 },
  plate: { color: "#a57c3d", bands: 0.42, fill: 0.34, soft: 1, wave: 0.012, streak: 0.02, env: 0.7 },
  bore: { color: "#b08a48", bands: 0, fill: 0, soft: 1, wave: 0.01, streak: 0, env: 0.3 },
} satisfies Record<string, Finish>;

/** Aged brushed brass, lit in camera space. uCity adds passing amber and red street light on edges that face the road. */
export function createBrass(finish: Finish, envMap: THREE.Texture, maps: ReturnType<typeof createBrushedMaps>, patina: THREE.Texture) {
  const uniforms = uniformsFor(finish, patina);
  const mat = new THREE.MeshStandardMaterial({
    color: finish.color,
    metalness: 1,
    roughness: 0.27,
    ...maps,
    normalScale: new THREE.Vector2(0.55, 0.55),
    envMap,
    envMapIntensity: finish.env,
  });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPat;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPat = position.xy * .25 + position.z * vec2(.31, .17);");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vPat; uniform sampler2D uPatina; uniform float uTime, uCity, uSpan, uShift, uWave; uniform vec3 uFace, uAlong, uAcross; uniform vec4 uBands;
        float softbox(float s, float c, float w){ return 1. - smoothstep(w - uBands.z, w + uBands.z * 1.65, abs(s - c)); }`,
      )
      .replace(
        "#include <envmap_physical_pars_fragment>",
        THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/inverseTransformDirection\( (\w+), viewMatrix \)/g, "$1"),
      )
      // pure metal has no diffuse light, so skip that half of the reflection lookup
      .replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace(/\w+ \+= getIBLIrradiance\( geometryNormal \);/g, ""))
      .replace("#include <color_fragment>", "#include <color_fragment>\nvec4 pat = texture2D(uPatina, vPat);\ndiffuseColor.rgb *= mix(vec3(1.04), vec3(.80, .77, .70), smoothstep(.4, .8, pat.r));")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= mix(.88, 1.3, smoothstep(.35, .75, pat.r));")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        // hand-finished faces are never optically flat
        #ifdef USE_TANGENT
        normal = normalize(normal + vTangent * (pat.g - .5) * uWave + vBitangent * (pat.b - .5) * uWave);
        #endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec3 rr = reflect(-normalize(vViewPosition), normal);
        float rf = dot(rr, uFace);
        if (rf > .4 && uBands.x > 0.) {
          // long, slightly leaning softboxes; brushing breaks up their edges
          float bs = (dot(rr, uAlong) + dot(rr, uAcross) * .8) / rf / uSpan + (roughnessFactor / roughness - 1.) * uBands.w + uShift;
          bs = mod(bs + 1.09, 2.18) - 1.09;
          float L = softbox(bs, -.90, .075) * .95 + softbox(bs, -.52, .10) * 1.05 + softbox(bs, -.10, .11) * .95
                  + softbox(bs, .34, .09) * .9 + softbox(bs, .72, .085) * 1.05 + softbox(bs, 1.04, .07) * .95;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .92, .76) * (min(L, 1.1) * uBands.x + uBands.y) * smoothstep(.4, .9, rf);
        }
        if (uCity > 0.) {
          float px = -vViewPosition.x / vViewPosition.z * 9., down = smoothstep(-.05, -.95, rr.y);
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

/**
 * The plate and the metal inside the lock fill the screen on the way through, so they use only what they need:
 * one brushed normal, one reflection lookup, the softboxes and the lamp of the cafe. Same formulas as the key's material.
 */
export function createLockBrass(finish: Finish, envMap: THREE.Texture, maps: ReturnType<typeof createBrushedMaps>, patina: THREE.Texture) {
  const h = (envMap.image as { height: number }).height, mips = Math.log2(h) - 2;
  const uniforms = {
    ...uniformsFor(finish, patina),
    uColor: { value: new THREE.Color(finish.color) }, uEnv: { value: finish.env }, envMap: { value: envMap }, brushed: { value: maps.normalMap },
    uLamp: { value: new THREE.Vector3() }, uLampColor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: { ENVMAP_TYPE_CUBE_UV: "", CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** mips, 112))).toString(), CUBEUV_TEXEL_HEIGHT: (1 / h).toString(), CUBEUV_MAX_MIP: `${mips.toFixed(1)}`, ...(finish.bands ? { BANDS: "" } : {}) },
    vertexShader: `
      attribute vec4 tangent; varying vec3 vN, vT, vB, vPos; varying vec2 vPat, vU;
      void main(){
        vN = normalMatrix * normal; vT = (modelViewMatrix * vec4(tangent.xyz, 0.)).xyz; vB = cross(vN, vT) * tangent.w;
        vPat = position.xy * .25 + position.z * vec2(.31, .17); vU = uv;
        vec4 m = modelViewMatrix * vec4(position, 1.); vPos = m.xyz; gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `
      #include <common>
      #include <cube_uv_reflection_fragment>
      varying vec3 vN, vT, vB, vPos; varying vec2 vPat, vU;
      uniform sampler2D uPatina, brushed, envMap; uniform float uSpan, uShift, uWave, uEnv; uniform vec4 uBands;
      uniform vec3 uFace, uAlong, uAcross, uColor, uLamp, uLampColor, uSun, uSunColor;
      float softbox(float s, float c, float w){ return 1. - smoothstep(w - uBands.z, w + uBands.z * 1.65, abs(s - c)); }
      float ggx(vec3 n, vec3 v, vec3 l, float a2){
        vec3 hv = normalize(v + l); float nh = saturate(dot(n, hv)), nl = saturate(dot(n, l)), nv = saturate(dot(n, v)), d = nh * nh * (a2 - 1.) + 1.;
        return a2 / (PI * d * d) * .5 * nl / max(nl * sqrt(a2 + (1. - a2) * nv * nv) + nv * sqrt(a2 + (1. - a2) * nl * nl), 1e-5);
      }
      void main(){
        vec4 pat = texture2D(uPatina, vPat); vec3 t = normalize(vT), b = normalize(vB), n = normalize(vN), v = normalize(-vPos);
        vec2 br = (texture2D(brushed, vU).xy * 2. - 1.) * .55 + (pat.gb - .5) * uWave;
        n = normalize(n + t * br.x + b * br.y);
        vec3 color = uColor * mix(vec3(1.04), vec3(.80, .77, .70), smoothstep(.4, .8, pat.r));
        float rough = .22 * mix(.88, 1.3, smoothstep(.35, .75, pat.r)), a = rough * rough, a2 = a * a;
        vec3 rr = reflect(-v, n), light = textureCubeUV(envMap, normalize(mix(rr, n, a)), rough).rgb * uEnv;
        vec3 lamp = uLamp - vPos; float far = length(lamp), att = saturate(1. - pow4(far / .42)); light += uLampColor * (ggx(n, v, lamp / far, a2) * att * att / far);
        #ifdef BANDS
        light += uSunColor * ggx(n, v, uSun, a2);
        float rf = dot(rr, uFace);
        if (rf > .4) {
          float bs = mod((dot(rr, uAlong) + dot(rr, uAcross) * .8) / rf / uSpan + uShift + 1.09, 2.18) - 1.09;
          float L = softbox(bs, -.90, .075) * .95 + softbox(bs, -.52, .10) * 1.05 + softbox(bs, -.10, .11) * .95 + softbox(bs, .34, .09) * .9 + softbox(bs, .72, .085) * 1.05 + softbox(bs, 1.04, .07) * .95;
          light += vec3(1., .92, .76) * (min(L, 1.1) * uBands.x + uBands.y) * smoothstep(.4, .9, rf);
        }
        #endif
        gl_FragColor = vec4(color * light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}
/** Lamp and street light, in camera space like everything else in the metal shaders. */
export function lightLock(u: ReturnType<typeof createLockBrass>["uniforms"], camera: THREE.Camera, lamp: THREE.PointLight, sun: THREE.DirectionalLight) {
  u.uLamp.value.setFromMatrixPosition(lamp.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  u.uLampColor.value.copy(lamp.color).multiplyScalar(lamp.intensity);
  u.uSun.value.copy(sun.position).transformDirection(camera.matrixWorldInverse);
  u.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
}
