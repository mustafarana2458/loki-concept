"use client";
import { Suspense, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HeroStage, HERO_CAM } from "./HeroStage";
import { Interior } from "./Interior";

declare global {
  interface Window {
    __stillReady?: boolean;
  }
}

/** Interior end frame, matched to the photo: straight on to the sign wall. */
export const INTERIOR_CAM = {
  desktop: { pos: [0, 1.42, 6.3], look: [0, 1.13, 0], fov: 33.5 },
  mobile: { pos: [-0.05, 1.45, 6.3], look: [-0.05, 1.08, 0], fov: 42 },
} as const;

function InteriorCamera() {
  const size = useThree((s) => s.size), get = useThree((s) => s.get);
  useEffect(() => {
    const c = get().camera as THREE.PerspectiveCamera, v = size.width / size.height < 0.8 ? INTERIOR_CAM.mobile : INTERIOR_CAM.desktop;
    c.position.fromArray(v.pos);
    c.fov = v.fov;
    c.lookAt(v.look[0], v.look[1], v.look[2]);
    c.updateProjectionMatrix();
  }, [get, size]);
  return null;
}

function Ready() {
  let n = 0;
  useFrame(() => {
    if (++n === 4) window.__stillReady = true;
  });
  return null;
}

export default function StillCanvas({ scene }: { scene: "key" | "interior" }) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, HERO_CAM.z], fov: HERO_CAM.fov, near: 0.1, far: 60 }}
      gl={(p) => {
        const r = new THREE.WebGLRenderer({ ...p, antialias: true } as THREE.WebGLRendererParameters);
        r.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; // skips a slow, noisy driver query
        return r;
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping;
        gl.toneMappingExposure = scene === "key" ? 1.25 : 1.45;
      }}
      style={{ position: "fixed", inset: 0 }}
    >
      <Suspense fallback={null}>
        {scene === "key" ? (
          <HeroStage />
        ) : (
          <>
            <InteriorCamera />
            <Interior />
          </>
        )}
        <Ready />
      </Suspense>
    </Canvas>
  );
}
