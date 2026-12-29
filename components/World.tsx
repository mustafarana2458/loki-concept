"use client";
import { Suspense, use, useEffect, useMemo, useRef } from "react";
import { Canvas, useThree, type RootState } from "@react-three/fiber";
import * as THREE from "three";
import { createKeyGeometry } from "@/lib/keyGeometry";
import { createLock, DEPTH } from "@/lib/lock";
import { LOCK_AT, LOCK_SCALE, clamp, ramp, type Story } from "@/lib/story";
import { aimSoftboxes, createBrass, createBrushedMaps, createLockBrass, createPatina, FINISH, lightLock } from "@/lib/studio";
import { envTexture } from "@/lib/textures";
import { Interior, preloadInterior } from "./Interior";

export type Frame = Story["out"];
export type WorldApi = {
  /** Draw this exact moment. */
  draw(f: Frame, p: number, seconds: number): void;
  /** Upload and compile everything while nothing is moving. */
  warm(frames: () => Iterable<{ f: Frame; p: number }>): Promise<void>;
  canvas: HTMLCanvasElement;
  /** Used once by scripts/bake_env.mjs. */
  bake(): Promise<{ studio: string; room: string }>;
};
type Props = { room: boolean; dpr: number; onKey: (api: WorldApi) => void; onRoom: () => void; onLost: () => void };

function createKit(env: THREE.Texture) {
  const maps = createBrushedMaps(), patina = createPatina();
  const key = createBrass(FINISH.key, env, maps, patina), plate = createLockBrass(FINISH.plate, env, maps, patina), bore = createLockBrass(FINISH.bore, env, maps, patina);
  key.mat.transparent = true; // stays in one shader variant when it fades inside the flash
  const screw = new THREE.MeshStandardMaterial({ color: "#94703a", metalness: 1, roughness: 0.38, envMap: env, envMapIntensity: 0.6 });
  // before the click only a warm glow shows through the opening; the room is swapped in under the flash
  const glow = new THREE.MeshBasicMaterial({ color: "#e8c79c" });
  return { maps, patina, key, plate, bore, screw, glow, geo: createKeyGeometry(), lock: createLock(patina) };
}

type Kit = ReturnType<typeof createKit>;
type Parts = { key: THREE.Mesh; lock: THREE.Group; glow: THREE.Mesh; lamp: THREE.PointLight; sun: THREE.DirectionalLight; cafe(): THREE.Group | null };

/** Puts one moment of the story on the canvas. Plain three.js: nothing here goes through React. */
function direct(gl: THREE.WebGLRenderer, scene: THREE.Scene, get: () => RootState, kit: Kit, parts: Parts, room: boolean, plant: { current: number }): WorldApi {
  const { key: k, lock, glow, lamp, sun } = parts;
  const draw = (f: Frame, p: number, seconds: number) => {
    const { size } = get(), camera = get().camera as THREE.PerspectiveCamera;
    camera.position.copy(f.camPos).multiplyScalar(LOCK_SCALE).add(LOCK_AT);
    camera.quaternion.copy(f.camQuat);
    camera.fov = f.fov;
    camera.aspect = size.width / size.height;
    camera.near = 0.05 - 0.047 * ramp(p, 0.61, 0.68) + 0.047 * ramp(p, 0.88, 0.95);
    camera.far = 30;
    camera.updateProjectionMatrix();
    k.position.copy(f.keyPos).multiplyScalar(LOCK_SCALE).add(LOCK_AT);
    k.quaternion.copy(f.keyQuat);
    k.visible = f.keyAlpha > 0;
    kit.key.mat.opacity = f.keyAlpha;
    kit.key.uniforms.uTime.value = seconds % 1000;
    kit.key.uniforms.uCity.value = f.city;
    kit.key.uniforms.uSpan.value = f.span;
    // the key is small on phones: calmer brushing, or the reflections look ragged
    kit.key.uniforms.uBands.value.z = f.portrait ? 0.1 : 0.045;
    kit.key.uniforms.uBands.value.w = f.portrait ? 0.03 : FINISH.key.streak;
    kit.key.mat.normalScale.setScalar(f.portrait ? 0.22 : 0.55);
    kit.key.uniforms.uShift.value = kit.plate.uniforms.uShift.value = 0.9 * ramp(p, 0.02, 0.5);
    aimSoftboxes(kit.key.uniforms, f.keyRest, f.camQuat);
    aimSoftboxes(kit.plate.uniforms, lock.quaternion, f.camQuat);
    lock.visible = f.lockSeen;
    glow.visible = f.lockSeen && !(room && f.roomSeen);
    const cafe = parts.cafe();
    if (cafe) cafe.visible = f.roomSeen;
    lamp.intensity = 1.15 - 0.78 * ramp(p, 0.62, 0.78) - 0.12 * ramp(p, 0.78, 0.86);
    sun.intensity = 0.55 * (1 - 0.6 * f.inside);
    camera.updateMatrixWorld();
    lightLock(kit.plate.uniforms, camera, lamp, sun);
    lightLock(kit.bore.uniforms, camera, lamp, sun);
    plant.current = clamp((p - 0.9) / 0.07);
    gl.toneMappingExposure = f.exposure;
    gl.render(scene, camera);
  };
  return {
    draw,
    canvas: gl.domElement,
    bake: async () => (await import("@/lib/bakeEnv")).bakeEnvs(gl, parts.cafe()!),
    async warm(frames) {
      for (const o of [k, lock, glow, parts.cafe()]) if (o) o.visible = true;
      await gl.compileAsync(scene, get().camera);
      for (const { f, p } of frames()) {
        await new Promise((r) => setTimeout(r, 0));
        draw(f, p, 0);
      }
    },
  };
}

let studio: Promise<THREE.Texture> | null = null;
function Scene({ room, onKey, onRoom }: Omit<Props, "dpr" | "onLost">) {
  const { gl, scene, get } = useThree();
  const env = use((studio ??= envTexture("studio")));
  const key = useRef<THREE.Mesh>(null), lock = useRef<THREE.Group>(null), glow = useRef<THREE.Mesh>(null), lamp = useRef<THREE.PointLight>(null), sun = useRef<THREE.DirectionalLight>(null), cafe = useRef<THREE.Group>(null);
  const plant = useRef(0);
  const kit = useMemo(() => createKit(env), [env]);
  useEffect(
    () => () =>
      [kit.maps.normalMap, kit.maps.roughnessMap, kit.patina, kit.key.mat, kit.plate.mat, kit.bore.mat, kit.screw, kit.glow, kit.geo, kit.lock.face, kit.lock.body, kit.lock.door, kit.lock.far, kit.lock.paint, kit.lock.farPaint].forEach((d) => d.dispose()),
    [kit],
  );
  useEffect(() => {
    const parts = { key: key.current!, lock: lock.current!, glow: glow.current!, lamp: lamp.current!, sun: sun.current!, cafe: () => cafe.current };
    onKey(direct(gl, scene, get, kit, parts, room, plant));
  }, [gl, scene, get, kit, room, onKey]);
  return (
    <>
      <mesh ref={key} geometry={kit.geo} material={kit.key.mat} scale={LOCK_SCALE} />
      <group ref={lock} position={LOCK_AT} scale={LOCK_SCALE}>
        <mesh geometry={kit.lock.face} material={kit.plate.mat} renderOrder={-3} />
        <mesh geometry={kit.lock.body} material={kit.bore.mat} renderOrder={-2} />
        {/* drawn first, so the cafe behind them costs nothing */}
        <mesh geometry={kit.lock.door} material={kit.lock.paint} renderOrder={-1} />
        <mesh geometry={kit.lock.far} material={kit.lock.farPaint} />
        {[-0.82, 0.82].map((y) => (
          <mesh key={y} position={[0, y, 0.09]} rotation={[Math.PI / 2, 0, 0]} material={kit.screw}>
            <cylinderGeometry args={[0.05, 0.058, 0.03, 32]} />
          </mesh>
        ))}
        <mesh ref={glow} position={[0, 0, -DEPTH - 0.6]} material={kit.glow}>
          <planeGeometry args={[8, 8]} />
        </mesh>
      </group>
      {/* never hidden: changing the number of lamps would rebuild every shader */}
      <group position={LOCK_AT} scale={LOCK_SCALE}>
        <pointLight ref={lamp} position={[0, 0.1, -DEPTH - 0.35]} color="#ffe0b4" decay={1} distance={0.42} />
        <directionalLight ref={sun} position={[3, 4, 5]} color="#ffe2bd" />
      </group>
      {room && (
        <Suspense fallback={null}>
          <group ref={cafe}>
            <Interior plant={plant} onReady={onRoom} />
          </group>
        </Suspense>
      )}
    </>
  );
}

if (innerWidth / innerHeight >= 0.62 || window.__lokiRender) preloadInterior();

/** One renderer per canvas: development mode asks twice, and a second one would lose the reflection maps. */
const renderers = new WeakMap<object, THREE.WebGLRenderer>();

/** The live 3D. It never draws by itself: the page's single loop calls draw(). */
export default function World({ dpr, onLost, ...scene }: Props) {
  // leaving on purpose also ends the context: that is not a loss
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  return (
    <Canvas
      frameloop="never"
      dpr={dpr}
      resize={{ scroll: false, debounce: 0 }}
      gl={(p) => {
        const made = renderers.get(p.canvas);
        if (made) return made;
        const r = new THREE.WebGLRenderer({ ...p, antialias: true, alpha: true, powerPreference: "high-performance" } as THREE.WebGLRendererParameters);
        r.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; // skips a slow, noisy driver query
        r.domElement.addEventListener("webglcontextlost", () => here.current && onLost());
        renderers.set(p.canvas, r);
        return r;
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping;
      }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <Scene {...scene} />
      </Suspense>
    </Canvas>
  );
}
