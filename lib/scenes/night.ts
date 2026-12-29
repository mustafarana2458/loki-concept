import SETS from "../sets.json";
import { T } from "../timeline";
import { along, box, ease, seen, type Scene, type Size } from "./kit";

const N = SETS.night, HIGH = N.z1 - N.z0, row = (z: number) => (N.z1 - z) / HIGH;
/** The keyhole on the wall, in picture heights. */
const HOLE = { y: row(N.key.z), r: N.key.r / HIGH, bottom: row(N.key.bottom), foot: N.key.foot / HIGH };

/** The cafe with its lights down. The projected keyhole is a real opening in the picture: drawings behind it now, the street later. */
export function createNight(el: HTMLElement): Scene {
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const room = $("[data-room]"), lit = $("[data-room-lit]"), screen = $("[data-screen]"), film = $("[data-screen-film]"), hole = $("[data-hole]"), beam = $("[data-beam]");
  const art = [$("[data-art=workshops]"), $("[data-art=movies]")], text = [$("[data-night-text=workshops]"), $("[data-night-text=movies]")];
  let s: Size, H = 1;
  return {
    layout(size) {
      s = size;
      H = Math.max(s.h, s.w / N.aspect);
      const cx = s.w / 2, w = s.kind === "mobile" ? Math.max(0.84 * H, s.w) : N.aspect * H, ph = s.kind === "mobile";
      box(room, cx - w / 2, 0, w, H);
      room.style.transformOrigin = `50% ${(HOLE.y * 100).toFixed(2)}%`;
      const out = 0.03 * H;
      box(screen, cx - HOLE.r * H - out, (HOLE.y - HOLE.r) * H - out, 2 * (HOLE.r * H + out), (HOLE.bottom - HOLE.y + HOLE.r) * H + 2 * out);
      hole.style.cssText = `${screen.style.cssText};opacity:1`;
      art.forEach((a) => box(a, (HOLE.r - 0.5 / HIGH) * H + out, (0.03 / HIGH) * H, H / HIGH, (1.4 / HIGH) * H));
      box(beam, cx - 0.5 * H, 0, H, H);
      const side = cx - (HOLE.r + 0.045) * H, pad = s.w < 768 ? 20 : 40;
      if (ph) text.forEach((t) => box(t, 0, Math.min(HOLE.bottom * H + 0.045 * H, s.vis * 0.72), s.w, 0.2 * H));
      else {
        box(text[0], pad, (HOLE.y - 0.075) * H, side - pad, 0.3 * H);
        box(text[1], s.w - side, (HOLE.y - 0.075) * H, side - pad, 0.3 * H);
      }
    },
    show(u) {
      const on = u > 5 && u < T.zoom[1], z = ease(u, T.zoom);
      el.style.visibility = on ? "visible" : "hidden";
      el.style.opacity = on ? "1" : "0.000";
      lit.style.opacity = (1 - ease(u, T.lightsDown)).toFixed(3);
      if (!on) return;
      const change = ease(u, [T.movies[0] - 0.12, T.movies[0] + 0.14]), lamp = ease(u, T.beamOn), leave = ease(u, [T.zoom[0] - 0.05, T.zoom[0] + 0.3]);
      const scale = Math.exp(z * z * 0.35 * Math.log(16) + z * 0.65 * Math.log(16));
      room.style.transform = `scale(${scale.toFixed(4)})`;
      room.style.opacity = (1 - ease(u, [T.zoom[1] - 0.16, T.zoom[1]])).toFixed(3);
      screen.style.opacity = (lamp * (1 - leave)).toFixed(3);
      screen.style.visibility = leave < 1 && u > T.beamOn[0] ? "visible" : "hidden";
      hole.style.opacity = (1 - leave).toFixed(3);
      film.style.opacity = change.toFixed(3);
      beam.style.opacity = (0.5 * lamp * (1 - leave)).toFixed(3);
      const go = [along(u, [T.workshops[0], T.workshops[0] + 0.4]), along(u, [T.movies[0] + 0.05, T.movies[0] + 0.42])];
      art.forEach((a, i) => {
        a.style.setProperty("--t", go[i].toFixed(3));
        a.style.opacity = (i ? change : 1 - change).toFixed(3);
      });
      seen(text[0], ease(u, [T.workshops[0], T.workshops[0] + 0.2]) * (1 - ease(u, [T.movies[0] - 0.2, T.movies[0] - 0.02])), false);
      seen(text[1], ease(u, [T.movies[0] + 0.05, T.movies[0] + 0.25]) * (1 - leave), false);
    },
  };
}
