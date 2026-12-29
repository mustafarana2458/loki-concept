"use client";
import { use, useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { bitmap, colorTexture, envTexture } from "@/lib/textures";
import ranges from "@/lib/interior.json";

/** Final warmth, matched to the white balance of the photos. */
const GRADE = new THREE.Color(1.0, 0.965, 0.9);

type Atlas = keyof typeof ranges;
const ATLASES = Object.keys(ranges) as Atlas[];
const TILES = { walnut: [0.8, 1.3], cream: [3.2, 3.2], olive: [2.6, 2.6], floor: [0.4, 0.4], plaster: [0.37, 0.37] } as const;
type Tile = keyof typeof TILES;
const SHINE: Record<string, [number, number]> = { walnut: [0.36, 0.5], leg: [0.42, 0.45], floor: [0.5, 0.22], ceramic: [0.22, 0.5], coffee: [0.12, 0.6], black: [0.45, 0.4], sign: [0.55, 0.4] };
const FLAT: Record<string, string> = { ceiling: "#ddd5c8", leg: "#4a3322", black: "#1e1a16", plinth: "#6a5240", sign: "#17130f", ceramic: "#e9e0d1", coffee: "#6b4630", lamp: "#ffffff" };

/** Lighting is baked; reflections only add sheen, and the lamps of the lock scene are skipped. */
const bakedOnly = (s: { fragmentShader: string }) => {
  s.fragmentShader = s.fragmentShader.replace(
    "#include <lights_fragment_begin>",
    THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|DIR)_LIGHTS > 0 \)/g, "#if 0"),
  ).replace(
    "#include <lights_fragment_maps>",
    THREE.ShaderChunk.lights_fragment_maps.replace(/\w+ \+= getIBLIrradiance\( geometryNormal \);/g, ""),
  );
};

const lightmaps = () => Promise.all(ATLASES.map((a) => bitmap(`/interior/lm_${a}.webp`, false)));
const materials = () => Promise.all([...Object.keys(TILES), "plant"].map((t) => bitmap(`/interior/${t}.webp`, true)));
/** Start every download at once, before the scene exists. */
export function preloadInterior() {
  useGLTF.preload("/interior/interior.glb", false, true);
  lightmaps().catch(() => {});
  materials().catch(() => {});
  bitmap("/env/room.webp", false).catch(() => {});
}

function build(gl: THREE.WebGLRenderer, source: THREE.Object3D, lm: ImageBitmap[], tiles: ImageBitmap[], env: THREE.Texture) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const light = Object.fromEntries(
    ATLASES.map((a, i) => {
      const t = colorTexture(lm[i]);
      t.channel = 1;
      t.anisotropy = aniso;
      return [a, t];
    }),
  );
  const tile = Object.fromEntries(
    (Object.keys(TILES) as Tile[]).map((n, i) => {
      const t = colorTexture(tiles[i]);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(...(TILES[n] as unknown as [number, number]));
      t.anisotropy = aniso;
      return [n, t];
    }),
  );
  const root = source.clone(true), cache = new Map<string, THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let p: THREE.Object3D | null = m;
    while (p && !ATLASES.includes(p.name as Atlas)) p = p.parent;
    const atlas = (p?.name ?? "furniture") as Atlas, name = (m.material as THREE.Material).name, id = `${atlas}/${name}`;
    let mat = cache.get(id);
    if (!mat) {
      const base = { map: tile[name] ?? null, color: new THREE.Color(tile[name] ? "#ffffff" : (FLAT[name] ?? "#ffffff")).multiply(GRADE), lightMap: light[atlas], lightMapIntensity: ranges[atlas] * Math.PI };
      if (name === "lamp") mat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe3b8").multiplyScalar(6) });
      else if (SHINE[name]) {
        mat = new THREE.MeshStandardMaterial({ ...base, roughness: SHINE[name][0], envMap: env, envMapIntensity: SHINE[name][1] });
        mat.onBeforeCompile = bakedOnly;
      } else mat = new THREE.MeshBasicMaterial(base);
      cache.set(id, mat);
    }
    m.material = mat;
  });
  const plant = colorTexture(tiles[tiles.length - 1]);
  const trash: { dispose(): void }[] = [plant, ...Object.values(light), ...Object.values(tile), ...cache.values()];
  return { root, plant, trash };
}

/** Out-of-focus leaves close to the lens, from the second interior photo. They drift in at the end of the walk. */
function Plant({ map, fade }: { map: THREE.Texture; fade: { current: number } }) {
  const portrait = useThree((s) => s.size.width / s.size.height < 0.8), mat = useRef<THREE.MeshBasicMaterial>(null);
  return (
    <mesh position={portrait ? [-0.2, 1.0, 3.9] : [0.93, 0.82, 4.3]} renderOrder={5} onBeforeRender={() => void (mat.current!.opacity = fade.current)}>
      <planeGeometry args={portrait ? [0.62, 0.62] : [1.05, 1.05]} />
      <meshBasicMaterial ref={mat} map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

let files: Promise<[ImageBitmap[], ImageBitmap[], THREE.Texture]> | null = null;
export function Interior({ plant, onReady }: { plant: { current: number }; onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const { scene } = useGLTF("/interior/interior.glb", false, true);
  const [lm, tiles, env] = use((files ??= Promise.all([lightmaps(), materials(), envTexture("room")])));
  const room = useMemo(() => build(gl, scene, lm, tiles, env), [gl, scene, lm, tiles, env]);
  useEffect(() => {
    onReady();
    return () => room.trash.forEach((d) => d.dispose());
  }, [room, onReady]);
  return (
    <>
      <primitive object={room.root} />
      <Plant map={room.plant} fade={plant} />
    </>
  );
}
