"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import * as THREE from "three";
import { projectOutline } from "@/lib/outline";
import { createPassage } from "@/lib/passage";
import { createSound, type Sound } from "@/lib/sound";
import { CLICK, SCREENS, SWITCH, clamp, createStory, ramp, type Story, type View } from "@/lib/story";
import type { WorldApi } from "./World";
import { Street } from "./Street";

const World = dynamic(() => import("./World"), { ssr: false });

declare global {
  interface Window {
    /** True once the loader has finished. */
    __siteReady?: boolean;
    /** Set by the promo video tool before any code runs. */
    __siteVideoCapture?: boolean;
    siteVideo?: { ready(): Promise<void> };
    /** Set by scripts/passage.mjs: live 3D at phone size, stepped by hand. */
    __lokiRender?: boolean;
    __loki?: { set(p: number): HTMLCanvasElement; bake(): Promise<{ studio: string; room: string }> };
  }
}

type Setup = { mode: "live" | "still"; room: boolean; dpr: number };

function hasWebGL() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export function Site() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const root = useRef<HTMLDivElement>(null), sound = useRef<Sound | null>(null), goInside = useRef<() => void>(() => {});
  const world = useRef<WorldApi | null>(null), roomReady = useRef(false);

  // decide once per visit, and again if the phone is turned
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () => {
      const w = document.documentElement.clientWidth, phone = w / innerHeight < 0.62 && !window.__lokiRender;
      const mode = calm.matches || !hasWebGL() ? "still" : "live", dpr = Math.min(devicePixelRatio, w < 768 && !window.__lokiRender ? 1.5 : 2);
      setSetup((s) => (s && s.mode === mode && s.room === !phone && (s.dpr === dpr || s.dpr < dpr) ? s : { mode, room: !phone, dpr }));
    };
    decide();
    calm.addEventListener("change", decide);
    addEventListener("resize", decide);
    return () => {
      calm.removeEventListener("change", decide);
      removeEventListener("resize", decide);
    };
  }, []);

  const onKey = useCallback((api: WorldApi) => void (world.current = api), []);
  const onRoom = useCallback(() => void (roomReady.current = true), []);
  const onLost = useCallback(() => setSetup((s) => s && { ...s, mode: "still" }), []);

  const mode = setup?.mode, room = setup?.room ?? true;
  useEffect(() => {
    if (!mode) return;
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    const el = root.current!, $ = <T extends Element = HTMLElement>(s: string) => el.querySelector<T & HTMLElement>(s)!;
    const stage = $("[data-stage]"), probe = $("[data-svh]"), veil = $("[data-veil]"), flash = $("[data-flash]"), line = $<SVGSVGElement>("[data-line]");
    const street = $("[data-street]"), layers = [...el.querySelectorAll<HTMLElement>("[data-layer]")], live = $("[data-live]"), film = $<HTMLCanvasElement>("[data-film]");
    const heroCopy = $("[data-hero-copy]"), endCopy = $("[data-end-copy]"), stills = [...el.querySelectorAll<HTMLElement>("[data-still]")];
    const filming = !!window.__siteVideoCapture, stepped = !!window.__lokiRender, isStill = mode === "still";
    const passage = !isStill && !room ? createPassage(film as unknown as HTMLCanvasElement) : null;
    const lenis = isStill || filming || stepped ? null : new Lenis({ lerp: 0.11, wheelMultiplier: 0.9, autoRaf: false });

    let view: View = { w: 0, h: 0, vis: 0 }, story: Story = null!, outline: ReturnType<typeof projectOutline> | null = null, paths: SVGPathElement[] = [];
    let settled = 0, target = 0, p = -1, drawn = -1, passageReady = !passage, dead = false, dirty = true;
    /** intro: loading -> metal -> done */
    let stageOf: "loading" | "metal" | "done" = "loading", pen = 0, loaded = 0, metalAt = 0, openAt = 0, warmed = false, warming = false, compiled = false;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, tilt = new THREE.Vector3(), hole = new THREE.Vector3(), q = new THREE.Quaternion();

    const measure = () => {
      const next = { w: stage.clientWidth, h: stage.clientHeight, vis: probe.clientHeight };
      if (next.w === view.w && next.h === view.h && next.vis === view.vis) return;
      view = next;
      story = createStory(view);
      dirty = true;
      const { w: W, h: H } = story.street;
      if (!isStill) Object.assign(street.style, { width: `${W}px`, height: `${H}px`, left: `${(view.w - W) / 2}px`, top: `${(view.vis - H) / 2}px` });
      passage?.resize(Math.round(view.w * Math.min(devicePixelRatio, 2.5)), Math.round(view.h * Math.min(devicePixelRatio, 2.5)));
      if (stageOf === "loading" && !isStill) {
        outline = projectOutline(story, view);
        line.setAttribute("viewBox", `0 0 ${view.w} ${view.h}`);
        line.replaceChildren(
          ...outline.segs.map((s) => {
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", s.d);
            path.setAttribute("stroke-dasharray", `0 ${s.len + 9}`);
            return path;
          }),
        );
        paths = [...line.querySelectorAll("path")];
      }
    };
    const drawPen = (k: number) => {
      const head = k * outline!.total;
      outline!.segs.forEach((s, i) => {
        const a = s.hop ? clamp(head - s.at - s.len - 50, 0, s.len) : 0, b = clamp(head - s.at, 0, s.len);
        paths[i].setAttribute("stroke-dasharray", `0 ${a} ${b - a} ${s.len + 9}`);
      });
    };

    measure();
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 0,
      end: () => el.offsetHeight - view.h,
      onUpdate: (s) => void (target = s.progress),
      onRefresh: (s) => void (target = s.progress),
    });
    target = trigger.progress;
    lenis?.on("scroll", ScrollTrigger.update);
    const hold = (e: Event) => e.preventDefault();
    lenis?.stop();
    if (!isStill) addEventListener("touchmove", hold, { passive: false });

    // real loading, counted piece by piece
    const images = [...el.querySelectorAll<HTMLImageElement>(isStill ? "[data-still] img" : "[data-layer] img")];
    const parts = images.length + (isStill ? 0 : room ? 3 : 1);
    let imagesIn = 0;
    images.forEach((im) => {
      const ok = () => void imagesIn++;
      im.decode().then(ok, ok);
    });
    const born = performance.now();
    const slow = () => performance.now() - born > 9000; // never hold the hero hostage to the cafe
    const count = () => (imagesIn + (isStill ? 0 : (world.current ? 1 : 0) + (room ? (roomReady.current ? 2 : 0) : 0))) / parts;
    const warm = async () => {
      warming = true;
      const withRoom = roomReady.current, stops = room ? [1, 0.86, 0.78, 0.6, 0.33, 0] : [0.5, 0.33, 0];
      await world.current!.warm(function* () {
        for (const s of stops) yield { f: story.at(s), p: s };
      });
      if (dead) return;
      warmed = withRoom || !room;
      warming = false;
      compiled = true;
      drawn = -1;
    };
    let finish!: () => void;
    const opened = new Promise<void>((r) => (finish = r));
    if (filming) window.siteVideo = { ready: () => opened };

    const open = (now: number) => {
      stageOf = "done";
      openAt = now;
      line.style.display = "none";
      lenis?.start();
      removeEventListener("touchmove", hold);
      el.dataset.ready = "";
      window.__siteReady = true;
      finish();
      if (passage) void passage.load().then(() => void (passageReady = true));
    };

    function intro(now: number, dt: number) {
      if (isStill) {
        if (imagesIn === images.length) {
          veil.style.opacity = "0";
          open(now);
        }
        return;
      }
      const k = count();
      if (world.current && (!room || roomReady.current || slow()) && !warmed && !warming) void warm();
      loaded = Math.max(loaded, warmed || (slow() && world.current && !warming) ? 1 : k * 0.94);
      if (stageOf === "loading") {
        pen = Math.min(loaded, pen + dt / 1500);
        drawPen(1 - (1 - pen) ** 1.6);
        if (pen >= 1 || filming || stepped) {
          if (!(warmed || slow()) || !world.current) return;
          drawPen(1);
          stageOf = "metal";
          metalAt = now;
        }
      }
      if (stageOf === "metal") {
        // the line stays where it is while the metal fills in underneath, then the city lights come up
        const t = filming || stepped ? 9 : (now - metalAt) / 1000;
        live.style.opacity = String(ramp(t, 0, 0.7));
        line.style.opacity = String(1 - ramp(t, 0.45, 1.1));
        veil.style.opacity = String(1 - ramp(t, 0.55, 1.35));
        if (t > 1.35) open(now);
      }
    }

    function show(now: number) {
      const seconds = now / 1000;
      if (isStill) {
        const k = ramp(p, 0.4, 0.6);
        stills[1].style.opacity = String(k);
      } else {
        const alive = stageOf === "done" ? ramp((now - openAt) / 1000, 0, 2.5) : 0, swing = view.w < 768 ? 1.5 : 1;
        tilt.set((Math.sin(seconds * 0.53) * 0.018 * swing + mouse.y * 0.08) * alive, (Math.sin(seconds * 0.37) * 0.034 * swing + mouse.x * 0.15) * alive, Math.sin(seconds * 0.61) * 0.022 * alive);
        const f = story.at(p, tilt), s = f.street, filmOn = !!passage && p >= SWITCH;
        // 3D: skip it while phone frames play, and when nothing moves
        const resting = p > CLICK + 0.075 && drawn === p && !dirty;
        if (world.current && compiled && !warming && !filmOn && !resting) {
          world.current.draw(f, p, seconds);
          drawn = p;
          dirty = false;
        }
        film.style.visibility = filmOn && passage.draw(p, ramp(settled, 0, 1)) ? "visible" : "hidden";
        live.style.visibility = filmOn ? "hidden" : "visible";
        street.style.visibility = veil.style.visibility = s.seen ? "visible" : "hidden";
        if (s.seen) {
          const zoom = Math.max(0.965, s.scale);
          layers.forEach((l, i) => {
            const near = 1 + i * 0.05, push = (i + 1) * 5 * alive;
            l.style.transform = `translate3d(${(s.x * near - mouse.x * push).toFixed(2)}px,${(s.y * near - mouse.y * push * 0.6).toFixed(2)}px,0) scale(${(zoom * (1 + i * 0.012)).toFixed(4)})`;
          });
          if (stageOf === "done") veil.style.opacity = s.veil.toFixed(3);
        }
        flash.style.visibility = f.flash > 0.002 ? "visible" : "hidden";
        if (f.flash > 0.002) {
          hole.set(0, 0, 0).sub(f.camPos).applyQuaternion(q.copy(f.camQuat).invert());
          const px = view.h / 2 / Math.tan((f.fov * Math.PI) / 360);
          flash.style.opacity = f.flash.toFixed(3);
          flash.style.transform = `translate3d(${((hole.x / -hole.z) * px).toFixed(1)}px,${((-hole.y / -hole.z) * px).toFixed(1)}px,0) scale(${((0.35 + 1.25 * f.flash) * Math.max(view.w, view.h) * 0.006).toFixed(3)})`;
        }
      }
      const away = ramp(p, 0.01, 0.085), end = isStill ? ramp(p, 0.55, 0.7) : ramp(p, 0.93, 0.985);
      heroCopy.style.opacity = String(1 - away);
      heroCopy.style.visibility = away === 1 ? "hidden" : "visible";
      endCopy.style.opacity = String(end);
      endCopy.style.visibility = end ? "visible" : "hidden";
      el.toggleAttribute("data-inside", p > (isStill ? 0.5 : 0.885));
    }

    // last resort only: if frames stay slow, soften one step, and only while the page rests
    let slowFrames = 0, frames = 0, still = 0;
    const watch = (dt: number, moving: boolean) => {
      if (filming || stepped || stageOf !== "done" || dt > 250) return;
      still = moving ? 0 : still + dt;
      frames++;
      if (dt > 24) slowFrames++;
      if (frames < 240) return;
      if (slowFrames / frames > 0.5) {
        if (still < 400) return;
        setSetup((s) => (s && s.dpr > 1.25 ? { ...s, dpr: Math.max(1.25, s.dpr * 0.85) } : s));
      }
      frames = slowFrames = 0;
    };

    let before = performance.now();
    const loop = () => {
      const now = performance.now(), dt = Math.max(0, now - before);
      before = now;
      if (document.hidden && !filming) return;
      lenis?.raf(now);
      if (stageOf !== "done") intro(now, Math.min(dt, 50));
      // hold just before anything that has not arrived yet
      if (room && !isStill && !warmed && !warming && roomReady.current && stageOf === "done") void warm();
      const goal = isStill ? target : Math.min(target, room ? (warmed ? 1 : 0.22) : passageReady ? 1 : CLICK - 0.004);
      const was = p;
      if (p < 0 || filming || isStill) p = goal;
      else {
        p += (goal - p) * (1 - Math.exp(-Math.min(dt, 50) / 55));
        if (Math.abs(goal - p) < 0.00008) p = goal;
      }
      mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt / 260));
      mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt / 260));
      if (was >= 0 && stageOf === "done" && !isStill && was < CLICK !== p < CLICK) sound.current?.click();
      sound.current?.at(p, isStill ? 0.5 : CLICK);
      settled = clamp(settled + (was === p ? dt : -dt) / 260);
      show(now);
      watch(dt, was !== p);
    };
    if (stepped) {
      const wait = setInterval(() => {
        if (!world.current || !roomReady.current || imagesIn < images.length) return;
        clearInterval(wait);
        void warm().then(() => {
          window.__loki = {
            bake: () => world.current!.bake(),
            set(v) {
              world.current!.draw(story.at(v), v, 0);
              return world.current!.canvas;
            },
          };
        });
      }, 50);
    } else {
      gsap.ticker.lagSmoothing(0);
      gsap.ticker.add(loop);
    }

    const point = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / innerHeight) * 2 - 1;
    };
    const hidden = () => sound.current?.hidden(document.hidden);
    const resized = () => {
      const top = view.h;
      measure();
      if (top !== view.h || !passage) ScrollTrigger.refresh();
    };
    addEventListener("pointermove", point);
    addEventListener("resize", resized);
    document.addEventListener("visibilitychange", hidden);
    goInside.current = () => {
      lenis?.resize();
      const top = el.offsetHeight - view.h;
      if (lenis) lenis.scrollTo(top, { duration: 4.2, easing: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) });
      else scrollTo({ top });
    };
    return () => {
      dead = true;
      gsap.ticker.remove(loop);
      trigger.kill();
      lenis?.destroy();
      passage?.close();
      removeEventListener("touchmove", hold);
      removeEventListener("pointermove", point);
      removeEventListener("resize", resized);
      document.removeEventListener("visibilitychange", hidden);
      roomReady.current = false;
      world.current = null;
    };
  }, [mode, room]);

  useEffect(() => () => sound.current?.close(), []);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    sound.current ??= createSound();
    void sound.current.toggle(next);
  };

  const h = `calc(100lvh + ${SCREENS * 100}svh)`;
  return (
    <main ref={root} id="story" data-mode={mode} className="site relative" style={{ height: h }}>
      <div data-svh className="pointer-events-none invisible absolute h-svh w-px" aria-hidden="true" />
      <div data-stage className="sticky top-0 isolate h-lvh overflow-hidden bg-[#0a1a17]" aria-hidden="true">
        {mode !== "still" && <Street />}
        {mode === "still" && ["hero", "interior"].map((n) => (
          <picture key={n} data-still className="absolute inset-0" style={{ opacity: n === "hero" ? 1 : 0 }}>
            <source media="(max-aspect-ratio: 4/5)" srcSet={`/still/${n}-mobile.webp`} />
            <img src={`/still/${n}-desktop.webp`} alt="" className="h-full w-full object-cover" />
          </picture>
        ))}
        <div data-veil className="absolute inset-0 bg-deep" />
        <div data-live className="absolute inset-0 opacity-0">
          {setup?.mode === "live" && <World key={String(room)} room={room} dpr={setup.dpr} onKey={onKey} onRoom={onRoom} onLost={onLost} />}
        </div>
        <canvas data-film className="invisible absolute inset-0 h-full w-full" />
        <div data-flash className="flash invisible absolute" />
        <svg data-line className="absolute inset-0 h-full w-full" fill="none" stroke="var(--color-cream)" strokeWidth="1.6" strokeLinejoin="round" />
      </div>

      <header className="ui fixed inset-x-0 top-0 z-10 flex items-center justify-between px-5 pt-5 md:px-10 md:pt-8">
        <a href="#hero" aria-label="LO-KI Coffee, back to the start" className="logo block h-[20px] w-[104px] md:h-[26px] md:w-[132px]" />
        <nav className="flex items-center gap-1 md:gap-3" aria-label="Main">
          <button type="button" aria-pressed={soundOn} onClick={toggleSound} className="btn">
            <span className="sr-only">Sound </span>
            <svg viewBox="0 0 20 14" className="h-3.5 w-5" aria-hidden="true">
              {[4, 8, 12, 16].map((x, i) => (
                <line key={x} x1={x} x2={x} y1={soundOn ? [4, 1, 3, 5][i] : 6.4} y2={soundOn ? [10, 13, 11, 9][i] : 7.6} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              ))}
            </svg>
            <span aria-hidden="true">{soundOn ? "On" : "Off"}</span>
          </button>
          <button type="button" className="btn" onClick={() => goInside.current()}>Menu</button>
        </nav>
      </header>

      <section id="hero" className="absolute inset-x-0 top-0 h-svh" aria-labelledby="hero-title">
        <div data-hero-copy className="ui absolute inset-0">
          <div className="absolute inset-x-5 bottom-[74px] md:inset-x-10 md:bottom-12">
            <h1 id="hero-title" className="text-[27px] leading-[1.1] font-light tracking-[-0.03em] md:text-[clamp(40px,4vw,64px)]">
              Keeping it <span className="accent">lo-ki.</span>
            </h1>
            <p className="mt-3 text-[11px] font-light tracking-[0.02em] opacity-85 md:mt-4 md:text-[14px]">Specialty Coffee / Artisan Desserts</p>
          </div>
          <p className="absolute bottom-5 left-5 flex items-center gap-3 text-[10px] font-light tracking-[0.06em] opacity-80 md:bottom-12 md:left-auto md:right-10">
            <span className="block h-7 w-px bg-current" aria-hidden="true" />
            Scroll
          </p>
        </div>
      </section>
      <div id="passage" className="absolute inset-x-0 h-svh" style={{ top: "110svh" }} aria-hidden="true" />
      <section id="interior" className="absolute inset-x-0 bottom-0 h-lvh" aria-label="Inside the cafe">
        <div className="sticky top-0 h-svh">
          <p data-end-copy className="invisible absolute inset-x-5 top-[17%] text-center text-[25px] font-light tracking-[-0.03em] text-deep md:top-[15.5%] md:text-[clamp(30px,2.9vw,48px)]">
            Keeping it <span className="accent">lo-ki.</span>
          </p>
        </div>
      </section>
    </main>
  );
}
