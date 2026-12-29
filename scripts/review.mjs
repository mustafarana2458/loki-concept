// node scripts/review.mjs <url> <desktop|mobile> <shots|video|fallback>
//   shots     review/phase-1/<device>-{000..100}.png, the loader half way, the click and the middle of the lock
//   video     review/phase-1/<device>-scroll.mp4, stepped frame by frame on a controlled clock, so it is smooth on any machine
//   fallback  public/still/*.webp for reduced motion and browsers without WebGL
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
const [url, device, what] = process.argv.slice(2), out = "review/phase-1", desk = device === "desktop";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const view = desk ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: what === "fallback" ? 1.4 : 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const p = await b.newPage(view);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(device, m.type(), m.text().slice(0, 300)));
p.on("pageerror", (e) => console.log(device, "pageerror", e.message));
const to = (k) => p.evaluate((k) => scrollTo(0, (document.querySelector("#story").offsetHeight - innerHeight) * k), k);

if (what === "video") {
  // every clock on the page moves exactly one film frame at a time
  await p.addInitScript(() => {
    let now = 0;
    performance.now = () => now;
    const seen = new WeakMap();
    window.__step = (ms) => {
      now += ms;
      for (const a of document.getAnimations()) {
        if (!seen.has(a)) {
          seen.set(a, [now, Number(a.currentTime ?? 0)]);
          a.pause();
        }
        const [t, c] = seen.get(a), at = c + now - t, end = a.effect.getComputedTiming().endTime;
        if (at >= end) a.finish();
        else a.currentTime = at;
      }
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    };
  });
  const tmp = `.cache/film-${device}`, fps = 30;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  await p.goto(url, { waitUntil: "load" });
  const ease = (t) => t * t * (3 - 2 * t), plan = [];
  for (let i = 0; i < 4.4 * fps; i++) plan.push(0);
  for (let i = 0; i <= 6.6 * fps; i++) plan.push(ease(i / (6.6 * fps)));
  for (let i = 0; i < 1.3 * fps; i++) plan.push(1);
  for (let i = 0; i <= 2.6 * fps; i++) plan.push(1 - ease(i / (2.6 * fps)));
  for (let i = 0; i < 0.7 * fps; i++) plan.push(0);
  let n = 0, last = 0;
  for (const k of plan) {
    if (k !== last) await to(k);
    last = k;
    await p.evaluate((ms) => window.__step(ms), 1000 / fps);
    await p.screenshot({ path: `${tmp}/${String(n++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
  }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", `${tmp}/%04d.jpg`, "-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}/${device}-scroll.mp4`]);
  console.log(device, "video", n, "frames");
} else {
  await p.goto(url, { waitUntil: "commit" });
  if (what === "shots") {
    await p.waitForFunction(() => {
      const s = [...document.querySelectorAll("[data-line] path")];
      return s.length && s.some((e, i) => i > 3 && +e.getAttribute("stroke-dasharray").split(" ")[2] > 40);
    });
    await p.screenshot({ path: `${out}/${device}-loader.png` });
  }
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(desk ? 1500 : 3000);
  if (what === "fallback") {
    await p.addStyleTag({ content: "header,[data-hero-copy],[data-end-copy],body>p{display:none!important}" });
    for (const [n, k] of [["hero", 0], ["interior", 1]]) {
      await to(k);
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `.cache/fb.${device}.${n}.png` });
      execFileSync("python", ["-c", `from PIL import Image;Image.open('.cache/fb.${device}.${n}.png').convert('RGB').save('public/still/${n}-${device}.webp',quality=82,method=6)`]);
    }
  } else
    for (const [name, k] of [["000", 0], ["020", 0.2], ["040", 0.4], ["060", 0.6], ["080", 0.8], ["100", 1], ["click", 0.567], ["inside-lock", 0.77]]) {
      await to(k);
      await p.waitForTimeout(1100);
      await p.screenshot({ path: `${out}/${device}-${name}.png` });
    }
  console.log(device, what, "ok");
}
await b.close();
