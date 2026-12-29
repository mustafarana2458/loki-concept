import type { Frames } from "../frames";
import { settle } from "../keyBox";
import { clamp, ramp } from "../story";
import { T } from "../timeline";
import { along, box, ease, plate, seen, type KeyPlayer, type Scene, type Size } from "./kit";

export const LIGHTS = 44;
const LOGO = 5.33; // width of the frontal key in lock units

const clock = (h: number) => {
  const m = Math.round((h * 60) / 10) * 10, hour = Math.floor(m / 60) % 24;
  return `${hour % 12 || 12}:${String(m % 60).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
};

/** The green shopfront from 9am to 2am. Small pictures of light are multiplied over one sharp picture of the boards. */
export function createVisit(el: HTMLElement, key: KeyPlayer, light: Frames): Scene {
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const wall = $("[data-facade]"), sky = $("[data-light]") as HTMLCanvasElement, lock = $("[data-plate=visit]"), logo = $("[data-end-logo]"), copy = $("[data-visit-text]"), now = $("[data-clock]"), dot = $("[data-day-dot]");
  const g = sky.getContext("2d")!;
  let s: Size, U = 1, unit = 1, big = 1, cx = 0, cy = 0, wide = 1, drawn = -1, said = "";
  return {
    layout(size) {
      s = size;
      U = s.vis;
      const ph = s.kind === "mobile", H = Math.max(s.h, s.w / 2.45);
      wide = Math.max(ph ? 1.04 * H : 2.6 * H, 1);
      box(wall, (s.w - wide) / 2, 0, wide, H);
      cx = s.w / 2;
      cy = (ph ? 0.3 : 0.3) * U;
      unit = (ph ? 0.043 : 0.062) * U;
      big = Math.min(s.w * (ph ? 0.74 : 0.46), 0.82 * U) / LOGO;
      plate(lock, cx - (s.w - wide) / 2, cy, unit);
      box(logo, cx - (big * LOGO) / 2, cy - (big * LOGO * 102.6) / 531.1 / 2, big * LOGO, (big * LOGO * 102.6) / 531.1);
      box(copy, 0, (ph ? 0.52 : 0.53) * U, s.w, 0.42 * U);
      drawn = -1;
    },
    show(u) {
      const here = u > T.facadeIn[0], q = here ? u : T.settle[1] + 0.3;
      seen(el, here ? 1 : 0, false);
      const slide = (1 - ease(q, T.facadeIn)) * (s.w + (wide - s.w) / 2 + 4), day = along(q, T.day);
      wall.style.transform = `translate3d(${slide.toFixed(2)}px,0,0)`;
      if (here) {
        const pos = day * (LIGHTS - 1);
        if (Math.abs(pos - drawn) > 0.02) {
          const i = Math.floor(pos), a = light.at(i);
          if (a) {
            g.globalAlpha = 1;
            const crop = s.kind === "mobile" ? 0.4 : 1, w = a.image.width, from = (w * (1 - crop)) / 2;
            g.drawImage(a.image, from, 0, w * crop, a.image.height, 0, 0, sky.width, sky.height);
            if (a.i === i) drawn = pos;
            // asked for only now: asking may let go of the first picture
            const b = light.at(Math.min(LIGHTS - 1, i + 1));
            if (b?.i === i + 1) {
              g.globalAlpha = pos - i;
              g.drawImage(b.image, from, 0, w * crop, b.image.height, 0, 0, sky.width, sky.height);
            }
          }
        }
      }
      const text = clock(9 + 17 * day);
      if (text !== said) now.textContent = said = text;
      dot.style.left = `${(day * 100).toFixed(2)}%`;
      seen(copy, here ? ease(q, [T.facadeIn[1] - 0.12, T.facadeIn[1] + 0.15]) : 0);
      const t = along(q, T.settle), done = ease(q, T.logo);
      lock.style.opacity = (1 - ramp(t, 0.15, 0.6)).toFixed(3);
      logo.style.opacity = done.toFixed(3);
      if (!here) return;
      if (t <= 0) key.turn(u, T.keyVisit, cx, cy, unit, true);
      else if (done < 1) {
        const m = settle(t), size = unit + (big - unit) * ramp(t, 0.1, 1);
        key.settle(t, cx + m.x * size, cy - m.y * size, size, 1 - clamp((done - 0.35) / 0.65));
      }
    },
  };
}
