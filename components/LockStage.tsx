"use client";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { KEY_LENGTH } from "@/lib/keyGeometry";
import { createBrass, createBrushedMaps, createStudioEnv, reflectionFrame } from "@/lib/studio";
import { KeyModel } from "./KeyModel";
import { Interior } from "./Interior";

/** Lock units are key units (cap height = 1). LOCK_SCALE turns them into metres in the cafe. */
export const LOCK_SCALE = 0.113;
export const LOCK_AT: [number, number, number] = [0, 1.42, 7.46];
const DEPTH = 1.1;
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

export type Shot = "enter" | "inside" | "glimpse";
const POSE = { pitch: 0, yaw: Math.PI / 2, roll: 0 };
type View = { pos: [number, number, number]; look: [number, number, number]; fov: number };
/** Camera marks in lock units: +z is the street side, -DEPTH is the cafe side. */
const VIEWS: Record<Shot, { desktop: View; mobile: View }> = {
  enter: {
    desktop: { pos: [4.1, 1.0, 5.6], look: [0.1, -0.05, 1.75], fov: 36 },
    mobile: { pos: [3.1, 1.25, 5.6], look: [0.32, 0.0, 1.05], fov: 47 },
  },
  inside: {
    desktop: { pos: [0.02, 0.02, -0.06], look: [0, 0, -2], fov: 62 },
    mobile: { pos: [0.015, 0.02, 0.0], look: [0, -0.03, -2], fov: 82 },
  },
  glimpse: {
    desktop: { pos: [0, 0.01, -0.6], look: [0, -0.2, -3], fov: 48 },
    mobile: { pos: [0, 0.01, -0.38], look: [0, -0.12, -3], fov: 73 },
  },
};

export function LockStage({ shot }: { shot: Shot }) {
  const gl = useThree((s) => s.gl), get = useThree((s) => s.get), size = useThree((s) => s.size);
  const kit = useMemo(() => {
    const flat = { pitch: 0, yaw: 0, roll: 0 }, view = new THREE.Vector3(0.6, 0.16, 0.75).normalize();
    const env = createStudioEnv(gl, flat, view);
    const maps = createBrushedMaps();
    const brass = createBrass(env.texture, maps, reflectionFrame(flat, view), 0.3, 0);
    // the plate is older and darker than the key, so the key reads in front of it
    brass.mat.color.set("#7d5c2e");
    brass.mat.envMapIntensity = 0.7;
    // inside the lock there is no studio, only light from the cafe
    const none = new THREE.Vector3();
    const steel = createBrass(env.texture, maps, { face: none, along: none, across: none }, 1, 0).mat;
    steel.color.set("#8d6b3c");
    steel.envMapIntensity = 0.28;
    const screw = new THREE.MeshStandardMaterial({ color: "#b08444", metalness: 1, roughness: 0.38, envMap: env.texture, envMapIntensity: 0.6 });
    const outer = rounded(0.66, 1.02, 0.3);
    const face = mergeGeometries([plate(outer, 0, 0.09, 0.09, 0.014), plate(rounded(HOLE.w + 0.36, HOLE.half + 0.13, 0.3), 0, 0.135, 0.06, 0.016)])!;
    // body of the lock: stepped rings, so the thickness reads as real parts
    const body = mergeGeometries([
      plate(rounded(0.6, 0.9, 0.25), 0.05, 0.0, 0.3, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.012, -0.3, 0.1, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.05, -0.4, 0.42, 0.012),
      plate(rounded(0.6, 0.9, 0.25), 0.0, -0.82, DEPTH - 0.82, 0.02),
    ])!;
    // only the two boards around the lock need the opening; joints sit in the grooves
    const slab = (x0: number, x1: number, hole = false) => {
      const sh = new THREE.Shape([new THREE.Vector2(x0, -12), new THREE.Vector2(x1, -12), new THREE.Vector2(x1, 12), new THREE.Vector2(x0, 12)]);
      if (hole) sh.holes.push(opening(0.1));
      return new THREE.ExtrudeGeometry(sh, { depth: DEPTH - 0.04, bevelEnabled: false, curveSegments: 24 });
    };
    const slabs = [slab(-39, -1.9), slab(-1.9, 1.9, true), slab(1.9, 39)];
    const door = mergeGeometries(slabs)!;
    slabs.forEach((g) => g.dispose());
    door.translate(0, 0, -DEPTH + 0.02);
    const paint = new THREE.MeshStandardMaterial({ color: "#06463c", roughness: 0.55, metalness: 0, envMap: env.texture, envMapIntensity: 0.16 });
    paint.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDp = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vDp;").replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float g = abs(fract(vDp.x / 1.9 + .5) - .5) * 1.9;            // tongue-and-groove boards
        vec2 q = vec2(vDp.x * 17., vDp.y * .9); vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
        #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5453)
        float brush = mix(mix(H(vec2(0., 0.)), H(vec2(1., 0.)), f.x), mix(H(vec2(0., 1.)), H(vec2(1., 1.)), f.x), f.y);
        diffuseColor.rgb *= mix(.18, 1., smoothstep(.0, .03, g)) * (.9 + .2 * brush);`,
      );
    };
    return { env, maps, brass: brass.mat, steel, screw, face, body, door, paint };
  }, [gl]);
  useEffect(
    () => () => [kit.env, kit.maps.normalMap, kit.maps.roughnessMap, kit.brass, kit.steel, kit.screw, kit.face, kit.body, kit.door, kit.paint].forEach((d) => d.dispose()),
    [kit],
  );
  useEffect(() => {
    const c = get().camera as THREE.PerspectiveCamera, v = VIEWS[shot][size.width / size.height < 0.8 ? "mobile" : "desktop"];
    const at = (p: [number, number, number]) => new THREE.Vector3(...p).multiplyScalar(LOCK_SCALE).add(new THREE.Vector3(...LOCK_AT));
    c.position.copy(at(v.pos));
    c.near = 0.002;
    c.far = 30;
    c.fov = v.fov;
    c.lookAt(at(v.look));
    c.updateProjectionMatrix();
  }, [get, size, shot]);
  return (
    <>
      <Interior />
      <group position={LOCK_AT} scale={LOCK_SCALE}>
        <mesh geometry={kit.face} material={kit.brass} />
        <mesh geometry={kit.body} material={kit.steel} />
        <mesh geometry={kit.door} material={kit.paint} />
        {[-0.82, 0.82].map((y) => (
          <mesh key={y} position={[0, y, 0.09]} rotation={[Math.PI / 2, 0, 0]} material={kit.screw}>
            <cylinderGeometry args={[0.05, 0.058, 0.03, 32]} />
          </mesh>
        ))}
        {/* cafe light arriving through the opening, street light on the outside */}
        <pointLight position={[0, 0.1, -DEPTH - 0.35]} color="#ffb765" intensity={shot === "enter" ? 1.7 : shot === "inside" ? 0.5 : 0.32} decay={1} distance={0.42} />
        {shot === "enter" && (
          <>
            <directionalLight position={[3, 4, 5]} color="#ffe2bd" intensity={0.55} />
            <group position={[0, 0, 0.3 + KEY_LENGTH / 2]} rotation={[0, POSE.yaw, 0]}>
              <KeyModel pose={POSE} city={0} view={[0.6, 0.16, 0.6]} />
            </group>
          </>
        )}
      </group>
    </>
  );
}
