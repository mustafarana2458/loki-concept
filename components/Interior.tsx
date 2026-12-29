"use client";
import { useEffect, useMemo } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import ranges from "@/lib/interior.json";

/** Final warmth, matched to the white balance of the photos. */
const GRADE = new THREE.Color(1.0, 0.965, 0.9);

type Atlas = keyof typeof ranges;
const ATLASES = Object.keys(ranges) as Atlas[];
const TILES = { walnut: [0.8, 1.3], cream: [3.2, 3.2], olive: [2.6, 2.6], floor: [0.4, 0.4], plaster: [0.37, 0.37] } as const;
type Tile = keyof typeof TILES;
const SHINE: Record<string, [number, number]> = { walnut: [0.36, 0.5], leg: [0.42, 0.45], floor: [0.5, 0.22], ceramic: [0.22, 0.5], coffee: [0.12, 0.6], black: [0.45, 0.4], sign: [0.55, 0.4] };
const FLAT: Record<string, string> = { ceiling: "#ddd5c8", leg: "#4a3322", black: "#1e1a16", plinth: "#6a5240", sign: "#17130f", ceramic: "#e9e0d1", coffee: "#6b4630", lamp: "#ffffff" };

/** Lighting is baked; reflections only add sheen, so their diffuse part is removed to avoid lighting twice. */
const dropEnvDiffuse = (s: { fragmentShader: string }) => {
  s.fragmentShader = s.fragmentShader.replace(
    "#include <lights_fragment_maps>",
    THREE.ShaderChunk.lights_fragment_maps.replace(/\w+ \+= getIBLIrradiance\( geometryNormal \);/g, ""),
  );
};

/** Out-of-focus leaves close to the lens, from the second interior photo. */
function Plant() {
  const t = useTexture("/interior/plant.webp"), portrait = useThree((s) => s.size.width / s.size.height < 0.8);
  const map = useMemo(() => {
    const m = t.clone();
    m.colorSpace = THREE.SRGBColorSpace;
    return m;
  }, [t]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={portrait ? [-0.2, 1.0, 3.9] : [0.93, 0.82, 4.3]} renderOrder={5}>
      <planeGeometry args={portrait ? [0.62, 0.62] : [1.05, 1.05]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function Interior({ plant = false }: { plant?: boolean }) {
  const gl = useThree((s) => s.gl);
  const { scene } = useGLTF("/interior/interior.glb");
  const lm = useTexture(ATLASES.map((a) => `/interior/lm_${a}.webp`));
  const tiles = useTexture(Object.keys(TILES).map((t) => `/interior/${t}.webp`));
  const { root, env, mats } = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const light = Object.fromEntries(
      ATLASES.map((a, i) => {
        const t = lm[i].clone();
        t.flipY = false;
        t.channel = 1;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        return [a, t];
      }),
    );
    const tile = Object.fromEntries(
      (Object.keys(TILES) as Tile[]).map((n, i) => {
        const t = tiles[i].clone();
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(...(TILES[n] as unknown as [number, number]));
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        return [n, t];
      }),
    );
    const root = scene.clone(true);
    const mats: THREE.Material[] = [];
    const cache = new Map<string, THREE.Material>();
    const shiny: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let p: THREE.Object3D | null = m;
      while (p && !ATLASES.includes(p.name as Atlas)) p = p.parent;
      const atlas = (p?.name ?? "furniture") as Atlas;
      const name = (m.material as THREE.Material).name;
      const id = `${atlas}/${name}`;
      let mat = cache.get(id);
      if (!mat) {
        const base = { map: tile[name] ?? null, color: new THREE.Color(tile[name] ? "#ffffff" : (FLAT[name] ?? "#ffffff")).multiply(GRADE), lightMap: light[atlas], lightMapIntensity: ranges[atlas] * Math.PI };
        if (name === "lamp") mat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe3b8").multiplyScalar(6) });
        else if (SHINE[name]) {
          const s = new THREE.MeshStandardMaterial({ ...base, roughness: SHINE[name][0], envMapIntensity: SHINE[name][1] });
          s.onBeforeCompile = dropEnvDiffuse;
          shiny.push(s);
          mat = s;
        } else mat = new THREE.MeshBasicMaterial(base);
        cache.set(id, mat);
        mats.push(mat);
      }
      m.material = mat;
    });
    // one reflection capture of the room itself, taken once from just above the tables
    const probe = new THREE.Scene();
    probe.background = new THREE.Color(0.05, 0.03, 0.016);
    probe.add(root);
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(probe, 0, 0.05, 30, { position: new THREE.Vector3(0, 1.1, 2.6) });
    pm.dispose();
    probe.remove(root);
    shiny.forEach((s) => (s.envMap = env.texture));
    return { root, env, mats: [...mats, ...Object.values(light), ...Object.values(tile)] };
  }, [gl, scene, lm, tiles]);
  useEffect(() => () => [env, ...mats].forEach((d) => d.dispose()), [env, mats]);
  return (
    <>
      <primitive object={root} />
      {plant && <Plant />}
    </>
  );
}
