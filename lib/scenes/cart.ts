import LINES from "../cart.json";
import SETS from "../sets.json";
import { clamp } from "../story";
import { T } from "../timeline";
import { along, box, ease, plate, seen, type KeyPlayer, type Scene, type Size } from "./kit";

const C = SETS.cart, [X0, X1, Y0, Y1] = C.box, WIDE = X1 - X0, HIGH = Y1 - Y0;
/** The lock sits on the left front panel; picture coordinates. */
const LOCK = { x: 0.368, y: 0.775 };

/** The calm street. The cart is drawn as a line, then the photo-like picture takes the line's place and its lamps come on. */
export function createCart(el: HTMLElement, key: KeyPlayer): Scene {
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const cart = $("[data-cart]"), off = $("[data-cart-off]"), on = $("[data-cart-on]"), ground = $("[data-cart-ground]"), copy = $("[data-cart-text]"), lock = $("[data-plate=cart]"), pen = $("[data-cart-line]") as HTMLCanvasElement;
  const g = pen.getContext("2d")!;
  const lines = LINES.map((l) => {
    let len = 0;
    for (let i = 2; i < l.length; i += 2) len += Math.hypot(l[i] - l[i - 2], (l[i + 1] - l[i - 1]) * HIGH);
    // drawn from the road upwards
    return { l, len, low: Math.max(...l.filter((_, i) => i % 2)) };
  }).sort((a, b) => b.low - a.low || b.len - a.len);
  let s: Size, U = 1, k = 1, x = 0, y = 0, drawn = -1, dpr = 1;
  const draw = (t: number) => {
    if (t === drawn) return;
    drawn = t;
    const w = pen.width, h = pen.height;
    g.clearRect(0, 0, w, h);
    if (!t) return;
    g.lineWidth = 1.5 * dpr;
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = "#fae9d9";
    g.beginPath();
    lines.forEach(({ l, len }, n) => {
      const start = (n / lines.length) * 0.72, part = clamp((t - start) / 0.28);
      if (!part) return;
      let left = len * part;
      g.moveTo((l[0] / 1000) * w, (l[1] / 1000) * h);
      for (let i = 2; i < l.length && left > 0; i += 2) {
        const dx = l[i] - l[i - 2], dy = l[i + 1] - l[i - 1], d = Math.hypot(dx, dy * HIGH) || 1, f = Math.min(1, left / d);
        g.lineTo(((l[i - 2] + dx * f) / 1000) * w, ((l[i - 1] + dy * f) / 1000) * h);
        left -= d;
      }
    });
    g.stroke();
  };
  return {
    layout(size) {
      s = size;
      U = s.vis;
      const ph = s.kind === "mobile", W = s.w / U;
      k = ph ? Math.min(0.62, (W * 0.9) / 0.652) : Math.min(1, (W - 0.62) / 0.7);
      x = ph ? s.w / 2 : s.w - Math.max(0.36 * k * U + 40, W * 0.27 * U);
      // scaled around the horizon, so eye level stays right
      const top = C.horizon + (Y0 - C.horizon) * k;
      y = top * U;
      box(cart, x + X0 * k * U, y, WIDE * k * U, HIGH * k * U);
      dpr = Math.min(devicePixelRatio, 2);
      pen.width = Math.round(WIDE * k * U * dpr);
      pen.height = Math.round(HIGH * k * U * dpr);
      drawn = -1;
      plate(lock, LOCK.x * WIDE * k * U, LOCK.y * HIGH * k * U, 0.034 * k * U);
      if (ph) box(copy, 0, 0.115 * U, s.w, 0.28 * U);
      else box(copy, s.w < 768 ? 20 : 40, 0.36 * U, Math.max(260, x - 0.36 * k * U - 60), 0.4 * U);
    },
    show(u) {
      const here = u > T.zoom[0] - 0.05 && u < T.facadeIn[1], q = here ? u : 14;
      seen(el, here ? 1 : 0, false);
      const real = ease(q, T.real), lit = ease(q, T.lit);
      draw(q > T.lit[1] ? 0 : along(q, T.draw));
      pen.style.opacity = (1 - ease(q, [T.real[1] - 0.05, T.lit[1]])).toFixed(3);
      off.style.opacity = (real * (1 - ease(q, [T.lit[1] - 0.08, T.lit[1]]))).toFixed(3);
      on.style.opacity = lit.toFixed(3);
      ground.style.opacity = lit.toFixed(3);
      lock.style.opacity = ease(q, [T.draw[1] - 0.1, T.draw[1] + 0.05]).toFixed(3);
      lock.style.filter = `brightness(${(0.62 + 0.3 * lit).toFixed(2)})`;
      seen(copy, here ? ease(q, [T.lit[0], T.lit[1]]) : 0);
      if (here) key.turn(u, T.keyCart, x + (X0 + LOCK.x * WIDE) * k * U, y + LOCK.y * HIGH * k * U, 0.034 * k * U);
    },
  };
}
