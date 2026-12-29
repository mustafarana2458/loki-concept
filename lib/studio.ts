import * as THREE from "three";

/** Brushed-metal detail: long horizontal scratches as roughness + normal maps. */
export function createBrushedMaps(size = 512) {
  const h = new Float32Array(size * size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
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

/** A small dark set with amber softboxes, rendered once into a reflection map. */
export function createStudioEnv(gl: THREE.WebGLRenderer) {
  const set = new THREE.Scene();
  const trash: { dispose(): void }[] = [];
  const panel = (w: number, h: number, pos: [number, number, number], color: string, power: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) } },
      vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v;uniform vec3 c;void main(){vec2 d=smoothstep(vec2(0.),vec2(.32),v)*smoothstep(vec2(0.),vec2(.32),1.-v);gl_FragColor=vec4(c*d.x*d.y,1.);}",
    });
    const p = new THREE.Mesh(g, m);
    p.position.set(...pos);
    p.lookAt(0, 0, 0);
    set.add(p);
    trash.push(g, m);
  };
  const g = new THREE.SphereGeometry(20, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec3 p;void main(){vec3 a=vec3(.010,.030,.027),b=vec3(.15,.092,.044);gl_FragColor=vec4(mix(a,b,smoothstep(-.5,.9,p.y*.7+p.x*-.35)),1.);}",
  });
  set.add(new THREE.Mesh(g, m));
  trash.push(g, m);
  panel(6.5, 6, [-6.4, 2.6, 6.2], "#ffd9a6", 5.4); // main softbox: what the front face reflects, left half
  panel(1.3, 7, [-1.6, 2.2, 9], "#ffc98c", 4.6); // narrow strip that falls across the K and I
  panel(12, 1.8, [0, 9, 1], "#ffe2b8", 8); // top edge light
  panel(10, 1.6, [0, -8, 4], "#ff8a3a", 2.4); // warm bounce from the road
  panel(2, 8, [9, 0, -2], "#6fbda9", 2); // faint green rim, right edges
  panel(9, 9, [6.5, 0.5, -10], "#ff9a48", 1.5); // what the right-hand sides reflect: warm street glow
  panel(16, 5, [0, -4, -10], "#ff7f36", 1.1); // and the undersides
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(set, 0.015);
  pm.dispose();
  trash.forEach((t) => t.dispose());
  return rt;
}
