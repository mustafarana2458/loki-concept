"use client";
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { tick } from "@/lib/random";
import { createKeyGeometry } from "@/lib/keyGeometry";
import { createBrass, createBrushedMaps, createStudioEnv, reflectionFrame, type KeyPose } from "@/lib/studio";

type Props = React.ComponentProps<"group"> & { pose: KeyPose; city?: number; span?: number; view?: [number, number, number] };

/** The LO-KI key. The letters are separate pieces that only ever move together. */
export function KeyModel({ pose, city = 1, span = 0.27, view, ...props }: Props) {
  const gl = useThree((s) => s.gl);
  const { pitch, yaw, roll } = pose, [vx, vy, vz] = view ?? [0, 0, 1];
  const parts = useMemo(() => {
    const p = { pitch, yaw, roll }, v = new THREE.Vector3(vx, vy, vz).normalize();
    const env = createStudioEnv(gl, p, v);
    const maps = createBrushedMaps();
    return { env, maps, brass: createBrass(env.texture, maps, reflectionFrame(p, v), span, city), geo: createKeyGeometry() };
  }, [gl, pitch, yaw, roll, city, span, vx, vy, vz]);
  useEffect(
    () => () => [parts.env, parts.maps.normalMap, parts.maps.roughnessMap, parts.brass.mat, parts.geo].forEach((d) => d.dispose()),
    [parts],
  );
  useFrame(() => {
    tick(parts.brass.uniforms.uTime);
  });
  return (
    <group {...props}>
      <mesh geometry={parts.geo} material={parts.brass.mat} />
    </group>
  );
}
