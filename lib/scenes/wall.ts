import { DRINKS, SHELF } from "../menu";
import SETS from "../sets.json";
import { T } from "../timeline";
import { box, ease, plate, seen, type KeyPlayer, type Scene, type Size } from "./kit";

const LOCK = { desktop: { door: 0.05, drawer: 0.036, wall: 0.072 }, mobile: { door: 0.036, drawer: 0.029, wall: 0.046 } };
/** Middle of the view on the wall, per stop. */
const VIEW = { desktop: { drinks: 0.0, desserts: -1.1 }, mobile: { drinks: 0.06, desserts: -1.07 } };

/** One long wall: cabinet, below it the chest, to the right the light switch. All of it moves as one flat picture. */
export function createWall(el: HTMLElement, key: KeyPlayer): Scene {
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const doors = [$("[data-door=l]"), $("[data-door=r]")], tint = $("[data-tint]"), text = $("[data-drink-text]"), night = $("[data-wall-night]"), glow = $("[data-cabinet-shade]");
  const drawer = $("[data-drawer]"), clip = $("[data-clip]"), under = $("[data-under]"), lip = $("[data-lip]"), sweet = $("[data-dessert-text]"), group = $("[data-drinks]");
  let s: Size, U = 1, D: (typeof SETS)["desktop"] = SETS.desktop, inX = 0, outX = 0, open = 0, top = 0, mouth = 0;

  return {
    layout(size) {
      s = size;
      U = Math.max(s.vis, s.w / 2.55);
      D = SETS[s.kind] as typeof D;
      const at = (q: HTMLElement, x: number, z: number, w: number, h: number) => box(q, x * U, -z * U, w * U, h * U);
      const [x0, x1] = D.wall, half = s.w / 2 / U, { cabinet: C, chest: K } = D, L = LOCK[s.kind], ph = s.kind === "mobile";
      inX = x0 - half - 0.02;
      outX = x1 + half + 0.02;
      // the pictures look down by `tilt`: what stands in front of the wall appears lower
      const tilt = (D.tilt * Math.PI) / 180, mid = (r: number[]) => (r[0] + r[1]) / 2, sz = (z: number, r: number[], out: number) => mid(r) + (z - mid(r)) * Math.cos(tilt) - out * Math.sin(tilt);
      top = sz(K.dz1, D.lower, 0.16);
      const doorTop = sz((C.z0 + C.z1) / 2, D.upper, 0.03) + (C.z1 - C.z0) / 2;
      mouth = doorTop - (C.z1 - C.z0) / 2;
      at($("[data-wall=upper]"), D.upperX[0], D.upper[1], D.upperX[1] - D.upperX[0], D.upper[1] - D.upper[0] + 0.0015);
      at($("[data-wall=lower-a]"), x0, D.lower[1], (x1 - x0) / 2 + 0.001, D.lower[1] - D.lower[0]);
      at($("[data-wall=lower-b]"), (x0 + x1) / 2, D.lower[1], (x1 - x0) / 2, D.lower[1] - D.lower[0]);
      at(tint, D.upperX[0], D.upper[1], D.upperX[1] - D.upperX[0], D.upper[1] - D.upper[0]);
      at(night, x0, D.upper[1], x1 - x0, D.upper[1] - D.lower[0]);
      at($("[data-cabinet]"), C.x0, doorTop, C.x1 - C.x0, C.z1 - C.z0);
      $("[data-cabinet]").style.perspective = `${2.4 * U}px`;
      const shelf = SHELF[s.kind];
      DRINKS.forEach((d, i) => {
        const b = $(`[data-drink=${d.id}]`), [x, up] = shelf.at[i], h = d.h * shelf.k, w = (h * d.size[0]) / d.size[1];
        const z = (up ? (D.cabinet as { shelves?: number[] }).shelves![0] : C.z0) + shelf.base;
        box(b, (x - w / 2 - C.x0) * U, (C.z1 - z - h) * U, w * U, h * U);
      });
      at(text, -(ph ? half : 0.5), C.z0 - (ph ? 0.05 : 0.075), ph ? half * 2 : 1, 0.25);
      plate($("[data-plate=door]"), 0.05 * U, ((C.z1 - C.z0) / 2) * U, L.door * U);
      // drawer
      const w = K.d1 - K.d0, front = K.dz1 - K.dz0;
      open = D.drawer.depth + 0.0125;
      at(clip, K.d0, top, w, 0.75);
      box(drawer, 0, (front + 0.003 - (D.drawer.depth + front + 0.0155)) * U, w * U, (D.drawer.depth + front + 0.0155) * U);
      box(under, 0.012 * w * U, front * U, w * 0.976 * U, 0.05 * U);
      box(lip, 0, 0, w * U, 0.06 * U);
      plate($("[data-plate=drawer]"), (w / 2) * U, (D.drawer.depth + 0.0155 + front / 2) * U, L.drawer * U);
      const put = (n: string, x: number, y: number, wide: number, ratio: number) => box($(`[data-sweet=${n}]`), x * U, y * U, wide * U, wide * ratio * U);
      if (ph) {
        put("croissants", 0.075, 0.035, 0.25, 234 / 341);
        put("topped", 0.4 - 0.032 - 0.19, 0.262, 0.19, 172 / 234);
      } else {
        put("croissants", 0.135, 0.042, 0.345, 234 / 341);
        put("topped", 1 - 0.031 - 0.25, 0.082, 0.25, 172 / 234);
      }
      at(sweet, ph ? -half : -0.74, VIEW[s.kind].desserts + (ph ? 0.4 : 0.405), ph ? half * 2 : 1.48, 0.16);
      plate($("[data-plate=wall]"), D.switch.x * U, -D.switch.z * U, L.wall * U);
    },
    show(u) {
      const on = u > T.wallIn[0] && u < T.wallOut[1], q = on ? u : u <= T.wallIn[0] ? 4.3 : 7.2, L = LOCK[s.kind], V = VIEW[s.kind];
      seen(el, on ? 1 : 0, on);
      const cx = inX * (1 - ease(q, T.wallIn)) + D.switch.view * ease(q, T.toSwitch) + (outX - D.switch.view) * ease(q, T.wallOut), cz = V.drinks + (V.desserts - V.drinks) * ease(q, T.down);
      const x = s.w / 2 - cx * U, y = s.vis / 2 + cz * U;
      el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
      const a = ease(q, T.doors), swing = a * 118;
      doors.forEach((d, i) => {
        d.style.transform = `rotateY(${((i ? 1 : -1) * swing).toFixed(2)}deg)`;
        d.style.setProperty("--shade", (0.55 * Math.sin((Math.min(swing, 90) * Math.PI) / 180)).toFixed(3));
      });
      glow.style.opacity = (0.8 * (1 - ease(q, [T.doors[0], T.doors[1] + 0.1]))).toFixed(3);
      group.style.pointerEvents = a > 0.7 ? "auto" : "none";
      tint.style.opacity = ease(q, [T.doors[0] + 0.15, T.doors[1] + 0.15]).toFixed(3);
      text.style.opacity = ease(q, [T.doors[1] - 0.12, T.doors[1] + 0.12]).toFixed(3);
      const o = ease(q, T.drawer);
      drawer.style.transform = `translate3d(0,${(o * open * U).toFixed(2)}px,0)`;
      under.style.transform = `translate3d(0,${(o * open * U).toFixed(2)}px,0)`;
      under.style.opacity = lip.style.opacity = Math.min(1, o * 3).toFixed(3);
      sweet.style.opacity = ease(q, [T.drawer[0] + 0.25, T.drawer[1] - 0.1]).toFixed(3);
      night.style.opacity = (0.88 * ease(q, T.lightsDown)).toFixed(3);
      if (!on) return;
      const C = D.cabinet, K = D.chest;
      key.turn(u, T.keyCabinet, x + (C.x0 + (C.x1 - C.x0) / 2 + 0.05) * U, y - mouth * U, L.door * U);
      key.turn(u, T.keyDrawer, x, y - (top - (K.dz1 - K.dz0) / 2 + 0.003) * U, L.drawer * U);
      key.turn(u, T.keySwitch, x + D.switch.x * U, y - D.switch.z * U, L.wall * U);
    },
  };
}
