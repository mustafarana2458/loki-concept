import { ramp } from "./story";

/** Shared by the baker and the page. Picture edges in lock units, the lock at 0, 0. */
export const KEY_FRAMES = 48;
export const KEY_BOX = { plate: [-1.1, 1.1, -1.45, 1.45], turn: [-5.6, 1.2, -4, 1.5], settle: [-3.3, 3.3, -1.7, 1.7] } as const satisfies Record<string, readonly [x0: number, x1: number, y0: number, y1: number]>;
export const DIST = 14, SIDE = 6, UP = 3;
/** The key leaves the lock and turns to face us; x, y is where its middle appears, seen from the lock. */
export function settle(t: number) {
  const e = ramp(t, 0.12, 1), z = 1.45 * (1 - e) + 1.5 * ramp(t, 0, 0.35) * (1 - ramp(t, 0.35, 1));
  return { e, z, x: (-SIDE * (1 - e) * z) / (DIST - z), y: (-UP * (1 - e) * z) / (DIST - z) };
}
