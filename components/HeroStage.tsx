"use client";
import { useThree } from "@react-three/fiber";
import { KeyModel } from "./KeyModel";
import { StreetNight } from "./StreetNight";
import { KEY_LENGTH } from "@/lib/keyGeometry";

export const HERO_CAM = { z: 9, fov: 30 };
const LANDSCAPE = { pitch: -0.12, yaw: -0.26, roll: -0.012 };
/** Hangs 4 degrees off vertical. */
const PORTRAIT = { pitch: -0.06, yaw: -0.24, roll: (-86 * Math.PI) / 180 };

/** Hero framing. Landscape: key across. Portrait: key hangs like on the cafe's own napkins. */
export function HeroStage() {
  const { width: w, height: h } = useThree((s) => s.size);
  const portrait = w / h < 0.8;
  const visH = 2 * HERO_CAM.z * Math.tan((HERO_CAM.fov * Math.PI) / 360), visW = (visH * w) / h;
  const pose = portrait ? PORTRAIT : LANDSCAPE;
  const scale = portrait ? (visH * 0.55) / KEY_LENGTH : Math.min((visW * 0.6) / KEY_LENGTH, 1.3);
  const keyY = portrait ? 0.125 : 0.115;
  return (
    <>
      <StreetNight view={{ w: visW, h: visH, camZ: HERO_CAM.z }} portrait={portrait} keyY={keyY} />
      <group position={[0, visH * keyY, 0]} rotation={[pose.pitch, pose.yaw, pose.roll]} scale={scale}>
        <KeyModel pose={pose} span={portrait ? 0.15 : 0.27} />
      </group>
    </>
  );
}
