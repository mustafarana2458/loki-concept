import type { createFrames } from "../frames";
import { KEY_BOX, KEY_FRAMES } from "../keyBox";
import { clamp, ramp } from "../story";

/** w, h: the whole stage. vis: the part never covered by phone browser bars. */
export type Size = { w: number; h: number; vis: number; kind: "desktop" | "mobile" };
export type Scene = { layout(s: Size): void; show(u: number): void };
export type Range = readonly [number, number];

export const along = (u: number, [a, b]: Range) => clamp((u - a) / (b - a));
export const ease = (u: number, [a, b]: Range) => ramp(u, a, b);

/** Hidden, but still reachable with the keyboard. */
export function seen(el: HTMLElement, opacity: number, touch = opacity > 0.6) {
  el.style.opacity = opacity.toFixed(3);
  el.style.pointerEvents = touch ? "auto" : "none";
}
export const box = (el: HTMLElement, x: number, y: number, w: number, h: number) =>
  Object.assign(el.style, { left: `${x.toFixed(2)}px`, top: `${y.toFixed(2)}px`, width: `${w.toFixed(2)}px`, height: `${h.toFixed(2)}px` });
/** Puts the lock plate picture on a point; `unit` is one lock unit in px. */
export function plate(el: HTMLElement, x: number, y: number, unit: number) {
  const [x0, x1, y0, y1] = KEY_BOX.plate;
  box(el, x + x0 * unit, y - y1 * unit, (x1 - x0) * unit, (y1 - y0) * unit);
}

type Frames = ReturnType<typeof createFrames>;
/** One small canvas shows the key at whichever lock is in use. */
export function createKeyPlayer(canvas: HTMLCanvasElement, turn: Frames, end: Frames) {
  const g = canvas.getContext("2d")!;
  let last = "", used = false;
  const draw = (set: Frames, name: keyof typeof KEY_BOX, t: number, x: number, y: number, unit: number, opacity: number) => {
    used = true;
    canvas.style.opacity = opacity.toFixed(3);
    const pos = clamp(t) * (KEY_FRAMES - 1), i = Math.round(pos), f = set.at(i);
    if (!f) return;
    const [x0, x1, y0, y1] = KEY_BOX[name], w = f.image.width, h = f.image.height;
    if (last !== name + f.i) {
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      else g.clearRect(0, 0, w, h);
      g.drawImage(f.image, 0, 0);
      last = name + f.i;
    }
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.style.transform = `translate3d(${(x + x0 * unit).toFixed(2)}px,${(y - y1 * unit).toFixed(2)}px,0) scale(${(((x1 - x0) * unit) / w).toFixed(5)},${(((y1 - y0) * unit) / h).toFixed(5)})`;
  };
  return {
    begin: () => void (used = false),
    /** Approach, go in, turn, vanish. Nothing is drawn outside the range. */
    turn(u: number, range: Range, x: number, y: number, unit: number, stay = false) {
      const t = along(u, range), out = stay ? 0 : ramp(u, range[1] + 0.02, range[1] + 0.16);
      if (t > 0 && out < 1) draw(turn, "turn", t, x, y, unit, ramp(t, 0, 0.14) * (1 - out));
    },
    settle: (t: number, x: number, y: number, unit: number, opacity: number) => draw(end, "settle", t, x, y, unit, opacity),
    end() {
      canvas.style.visibility = used ? "visible" : "hidden";
      if (!used) {
        turn.rest();
        end.rest();
      }
    },
  };
}
export type KeyPlayer = ReturnType<typeof createKeyPlayer>;
