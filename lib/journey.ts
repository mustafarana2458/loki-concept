import { createFrames, type Frames } from "./frames";
import { KEY_FRAMES } from "./keyBox";
import { createKeyPlayer, type Scene, type Size } from "./scenes/kit";
import { createCart } from "./scenes/cart";
import { createNight } from "./scenes/night";
import { LIGHTS, createVisit } from "./scenes/visit";
import { createWall } from "./scenes/wall";
import { ramp } from "./story";
import { CALM, PARTS, T, type Part } from "./timeline";

const AHEAD = 1.6, BEHIND = 2.4;
/** Further than this is a jump (End key, scrollbar, Menu from far away), not a scroll. */
const FAR = 3.5;
const names = Object.keys(PARTS) as Part[];
const CLICKS = [T.keyCabinet, T.keyDrawer, T.keySwitch, T.keyCart, T.keyVisit].map(([a, b]) => b - (b - a) * 0.06);
const run = (name: string) => Array.from({ length: KEY_FRAMES }, (_, i) => `/key/${name}-${String(i).padStart(2, "0")}.webp`);

/**
 * Everything after the interior. A pure function of the scroll position, like Phase 1:
 * show(u) puts every layer where it belongs. Pictures come and go per part.
 */
export function createJourney(root: HTMLElement, calm: boolean) {
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s);
  const turn = createFrames(run("turn")), end = createFrames(run("settle")), key = createKeyPlayer($<HTMLCanvasElement>("[data-key]")!, turn, end), veil = $("[data-calm-veil]")!;
  const light = createFrames(Array.from({ length: LIGHTS }, (_, i) => `/sets/light/${String(i).padStart(2, "0")}.webp`));
  const scenes: Scene[] = [createWall($("[data-wall-scene]")!, key), createNight($("[data-night-scene]")!), createCart($("[data-cart-scene]")!, key), createVisit($("[data-visit-scene]")!, key, light)];
  const extra: Partial<Record<Part, Frames[]>> = { cabinet: [turn], visit: [end, light] };
  const state: Record<string, { ready: boolean; asked: boolean }> = {};
  names.forEach((n) => (state[n] = { ready: false, asked: false }));
  let size: Size | null = null, dead = false;

  const pictures = (n: Part) => [...root.querySelectorAll<HTMLImageElement>(`img[data-part=${n}]`)];
  const src = (im: HTMLImageElement) => `/${im.dataset.pic!.replace("{v}", size!.kind)}.webp`;
  const fetchPart = async (n: Part) => {
    const st = state[n], kind = size!.kind;
    st.asked = true;
    const work: Promise<unknown>[] = pictures(n).map((im) => {
      im.src = src(im);
      return im.decode().catch(() => {}); // a missing picture must never lock the page
    });
    extra[n]?.forEach((f) => work.push(f.load()));
    await Promise.all(work);
    if (!dead && st.asked && size!.kind === kind) st.ready = true;
  };
  const drop = (n: Part) => {
    state[n] = { ready: false, asked: false };
    pictures(n).forEach((im) => im.removeAttribute("src"));
  };

  return {
    resize(next: Size) {
      const turned = size && size.kind !== next.kind;
      size = next;
      if (turned) names.forEach((n) => state[n].asked && drop(n));
      scenes.forEach((s) => s.layout(next));
    },
    /** Called every frame: asks for what is close, lets go of what is far. */
    keep(...at: number[]) {
      if (!size) return;
      for (const n of names) {
        const [a, b] = PARTS[n], st = state[n], near = (u: number, before: number, after: number) => u > a - before && u < b + after;
        if (!st.asked && at.some((u) => near(u, AHEAD, AHEAD))) void fetchPart(n);
        else if (st.asked && !at.some((u) => near(u, BEHIND + AHEAD, BEHIND))) drop(n);
      }
    },
    /** A jump skips what lies between: wait where we are until the destination is loaded, then arrive from close by. */
    leap(from: number, goal: number) {
      if (Math.abs(goal - from) < FAR) return null;
      return this.ready(goal) ? goal - Math.sign(goal - from) * 0.6 : from;
    },
    /** Fetch the first part while the visitor is still on the street. */
    prime: () => void (state.cabinet.asked || fetchPart("cabinet")),
    ready: (u: number): boolean => names.every((n) => state[n].ready || u <= PARTS[n][0] || u >= PARTS[n][1]),
    /** The scroll may run ahead of the pictures; the scene waits at the edge of the missing part. */
    gate(from: number, goal: number) {
      for (const n of names) {
        const [a, b] = PARTS[n];
        if (state[n].ready) continue;
        if (goal > a && from <= a + 0.001) goal = Math.min(goal, a);
        if (goal < b && from >= b - 0.001) goal = Math.max(goal, b);
      }
      return goal;
    },
    show(u: number) {
      let v = u;
      if (calm) {
        let near = 9;
        for (const [from, pose] of CALM) {
          if (u >= from) v = pose;
          near = Math.min(near, Math.abs(u - from));
        }
        if (u < CALM[0][0]) v = Math.min(u, 2.2);
        veil.style.opacity = (1 - ramp(near, 0.02, 0.14)).toFixed(3);
      }
      key.begin();
      scenes.forEach((s) => s.show(v));
      key.end();
    },
    /** One metal click each time a key finishes its turn. */
    clicked: (a: number, b: number) => CLICKS.some((c) => a < c !== b < c),
    /** 1 on the street, 0 in the room. */
    outside: (u: number) => ramp(u, T.zoom[0], T.zoom[1]),
    /** Is the scene behind the header bright? */
    bright: (u: number) => (calm ? u < CALM[2][0] : u < T.lightsDown[0] + 0.12),
    close() {
      dead = true;
      turn.close();
      end.close();
      light.close();
    },
  };
}
export type Journey = ReturnType<typeof createJourney>;
