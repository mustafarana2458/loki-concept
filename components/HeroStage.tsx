"use client";
import { useThree } from "@react-three/fiber";
import { KeyModel } from "./KeyModel";
import { CityNight } from "./CityNight";
import { KEY_LENGTH } from "@/lib/keyGeometry";

export const HERO_CAM = { z: 9, fov: 30 };

/** Hero framing. Landscape: key across. Portrait: key hangs like on the cafe's own napkins. */
export function HeroStage() {
  const { width: w, height: h } = useThree((s) => s.size);
  const portrait = w / h < 0.8;
  const visH = 2 * HERO_CAM.z * Math.tan((HERO_CAM.fov * Math.PI) / 360), visW = (visH * w) / h;
  const scale = portrait ? (visH * 0.66) / KEY_LENGTH : Math.min((visW * 0.64) / KEY_LENGTH, 1.3);
  const far = (HERO_CAM.z + 9) / HERO_CAM.z;
  return (
    <>
      <CityNight width={visW * far * 1.06} height={visH * far * 1.06} />
      <directionalLight position={[-3, 5, 5]} intensity={1.5} color="#ffbe7a" />
      <group position={[0, portrait ? visH * 0.07 : visH * 0.07, 0]} rotation={portrait ? [-0.1, -0.34, -1.4] : [-0.13, -0.27, -0.015]} scale={scale}>
        <KeyModel />
      </group>
    </>
  );
}
