"use client";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createKeyGeometry, createRailGeometry } from "@/lib/keyGeometry";
import { createBrushedMaps, createStudioEnv } from "@/lib/studio";

export function KeyModel(props: React.ComponentProps<"group">) {
  const gl = useThree((s) => s.gl);
  const parts = useMemo(() => {
    const env = createStudioEnv(gl);
    const maps = createBrushedMaps();
    const metal = new THREE.MeshPhysicalMaterial({
      color: "#cda868",
      metalness: 1,
      roughness: 0.34,
      ...maps,
      normalScale: new THREE.Vector2(0.4, 0.4),
      anisotropy: 0.55,
      envMap: env.texture,
      envMapIntensity: 1.15,
    });
    const rail = new THREE.MeshStandardMaterial({ color: "#1f170f", metalness: 0.7, roughness: 0.6, envMap: env.texture, envMapIntensity: 0.35 });
    return { env, maps, metal, rail, key: createKeyGeometry(), railGeo: createRailGeometry() };
  }, [gl]);
  useEffect(
    () => () => {
      [parts.env, parts.maps.normalMap, parts.maps.roughnessMap, parts.metal, parts.rail, parts.key, parts.railGeo].forEach((d) => d.dispose());
    },
    [parts],
  );
  return (
    <group {...props}>
      <mesh geometry={parts.key} material={parts.metal} castShadow receiveShadow />
      <mesh geometry={parts.railGeo} material={parts.rail} receiveShadow />
    </group>
  );
}
