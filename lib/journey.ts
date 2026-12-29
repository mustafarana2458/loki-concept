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
/** While the page rests there is time to look further ahead. */
const EARLY = 3.6;
/** Further than this is a jump (End key, scrollbar, Menu from far away), not a scroll. */
const FAR = 3.5;
/** Which scene a part belongs to, and the moments worth drawing in advance. */
const HOME: Record<Part, number> = { cabinet: 0, chest: 0, night: 1, cart: 2, visit: 3 };
const REHEARSE: Record<Part, number[]> = { cabinet: [2.6, 2.85, 3.7, 4.3], chest: [5.4, 6.8, 7.9, 9.1], night: [8.9, 10, 11.6], cart: [12.6, 14], visit: [14.8, 15.6, 17] };
const WARM = 16;
const names = Object.keys(PARTS) as Part[];
const CLICKS = [T.keyCabinet, T.keyDrawer, T.keySwitch, T.keyCart, T.keyVisit].map(([a, b]) => b - (b - a) * 0.06);
const run = (name: string) => Array.from({ length: KEY_FRAMES }, (_, i) => `/key/${name}-${String(i).padStart(2, "0")}.webp`);

/**
 * Everything after the interior. A pure function of the scroll position, like Phase 1:
 * show(u) puts every layer where it belongs. Pictures come and go per part.
 */
export function createJourney(root: HTMLElement, calm: boolean, filming = false) {
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s);
  const turn = createFrames(run("turn")), end = createFrames(run("settle")), key = createKeyPlayer($<HTMLCanvasElement>("[data-key]")!, turn, end), veil = $("[data-calm-veil]")!;
  const light = createFrames(Array.from({ length: LIGHTS }, (_, i) => `/sets/light/${String(i).padStart(2, "0")}.webp`));
  const scenes: Scene[] = [createWall($("[data-wall-scene]")!, key), createNight($("[data-night-scene]")!), createCart($("[data-cart-scene]")!, key), createVisit($("[data-visit-scene]")!, key, light)];
  const extra: Partial<Record<Part, Frames[]>> = { cabinet: [turn], visit: [end, light] };
  const state: Record<string, { ready: boolean; asked: boolean }> = {};
  names.forEach((n) => (state[n] = { ready: false, asked: false }));
  // big pictures cost a moment the first time they are drawn: do that unseen, ahead of time
  const homes = [$("[data-wall-scene]")!, $("[data-night-scene]")!, $("[data-cart-scene]")!, $("[data-visit-scene]")!];
  const fresh = new Map<Part, number>();
  let size: Size | null = null, dead = false;

  const pictures = (n: Part) => [...root.querySelectorAll<HTMLImageElement>(`img[data-part=${n}]`)];
  const src = (im: HTMLImageElement) => `/${im.dataset.pic!.replace("{v}", size!.kind)}.webp`;
  const fetchPart = async (n: Part) => {
    const st = state[n], kind = size!.kind;
    st.asked = true;
    const get = (im: HTMLImageElement) => {
      im.src = src(im);
      return im.decode().catch(() => {}); // a missing picture must never lock the page
    };
    const all = pictures(n), big = all.filter((im) => im.dataset.pic!.startsWith("sets/{v}")), small = all.filter((im) => !big.includes(im));
    // the big ones one after another, so no single frame has to take them all
    const row = async () => {
      for (const im of big) if (st.asked && state[n] === st) await get(im);
    };
    await Promise.all([row(), ...small.map(get), ...(extra[n]?.map((f) => f.load()) ?? [])]);
    if (!dead && st.asked && size!.kind === kind) {
      st.ready = true;
      fresh.set(n, WARM);
    }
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
    keep(resting: boolean, ...at: number[]) {
      if (!size || filming) return;
      for (const n of names) {
        const [a, b] = PARTS[n], st = state[n], near = (u: number, before: number, after: number) => u > a - before && u < b + after;
        if (!st.asked && at.some((u) => near(u, resting ? EARLY : AHEAD, AHEAD))) void fetchPart(n);
        else if (st.asked && !at.some((u) => near(u, EARLY + 0.6, BEHIND))) drop(n);
      }
    },
    /** A jump skips what lies between: wait where we are until the destination is loaded, then arrive from close by. */
    leap(from: number, goal: number) {
      if (filming || Math.abs(goal - from) < FAR) return null;
      return this.ready(goal) ? goal - Math.sign(goal - from) * 0.6 : from;
    },
    /** Fetch the first part while the visitor is still on the street. */
    prime: () => names.forEach((n) => (filming || n === "cabinet") && !state[n].asked && void fetchPart(n)),
    /** For the promo video tool: nothing is loaded or dropped half way through a film. */
    async all() {
      while (!dead && !names.every((n) => state[n].ready)) await new Promise((r) => setTimeout(r, 50));
    },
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
      scenes.forEach((s, i) => {
        const [part, left] = [...fresh].find(([n]) => HOME[n] === i) ?? [];
        s.show(v);
        if (!part) return;
        const e = homes[i], unseen = e.style.visibility === "hidden" || e.style.opacity === "0.000";
        if (unseen && left) {
          // rehearsal: a few moments of the coming scene, too faint to see
          const poses = REHEARSE[part];
          s.show(poses[Math.floor((1 - left / WARM) * poses.length)]);
          e.style.visibility = "visible";
          e.style.opacity = "0.004";
        }
        if (left) fresh.set(part, left - 1);
        else fresh.delete(part);
      });
      if (fresh.size && v < 2.2) key.begin();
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
