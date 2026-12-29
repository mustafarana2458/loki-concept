// node scripts/review.mjs <url> <desktop|mobile> <shots|video|fallback>
//   shots     review/final/<device>-<nn>-<section>.png
//   video     review/final/<device>-scroll.mp4, stepped frame by frame on a controlled clock, so it is smooth on any machine
//   fallback  public/still/*.webp for reduced motion and browsers without WebGL
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
const [url, device, what] = process.argv.slice(2), out = "review/final", desk = device === "desktop";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const view = desk ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: what === "fallback" ? 1.4 : 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const p = await b.newPage(view);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(device, m.type(), m.text().slice(0, 300)));
p.on("pageerror", (e) => console.log(device, "pageerror", e.message));
const to = (k) => p.evaluate((k) => scrollTo(0, document.querySelector("[data-svh]").clientHeight * k), k);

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
  const stay = (at, sec) => { for (let i = 0; i < sec * fps; i++) plan.push(at); };
  let from = 0;
  stay(0, 4.6);
  // place in screens, seconds to get there, seconds to stay
  for (const [at, go, hold] of [[2.2, 6, 0.9], [4.3, 4.2, 2.6], [7.15, 5, 1.1], [10, 5.4, 1], [10.95, 1.8, 1], [14.1, 5.6, 1.3], [18.2, 7.4, 2]]) {
    for (let i = 1; i <= go * fps; i++) plan.push(from + (at - from) * ease(i / (go * fps)));
    stay(at, hold);
    from = at;
  }
  let n = 0, last = 0, here = 0;
  for (const k of plan) {
    if (k !== last) await to(k);
    if (k === 4.3 && ++here % 25 === 20) await p.locator("[data-drink]").nth([0, 3, 4][Math.floor(here / 25)] ?? 2).click();
    last = k;
    await p.evaluate((ms) => window.__step(ms), 1000 / fps);
    await p.screenshot({ path: `${tmp}/${String(n++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
  }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", `${tmp}/%04d.jpg`, "-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}/${device}-scroll.mp4`]);
  console.log(device, "video", n, "frames");
} else {
  await p.goto(url, { waitUntil: "commit" });
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(desk ? 1500 : 3000);
  if (what === "fallback") {
    await p.addStyleTag({ content: "header,[data-hero-copy],[data-end-copy],body>p{display:none!important}" });
    for (const [n, k] of [["hero", 0], ["interior", 2.2]]) {
      await to(k);
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `.cache/fb.${device}.${n}.png` });
      execFileSync("python", ["-c", `from PIL import Image;Image.open('.cache/fb.${device}.${n}.png').convert('RGB').save('public/still/${n}-${device}.webp',quality=82,method=6)`]);
    }
  } else
    for (const [name, k] of [["00-hero", 0], ["01-interior", 2.2], ["02-cabinet-key", 3.2], ["03-drinks", 4.3], ["04-drawer-key", 5.95], ["05-desserts", 7.15], ["06-switch", 8.45], ["07-workshops", 10], ["08-movie-nights", 10.95], ["09-back-outside", 11.7], ["10-cart-line", 12.95], ["11-cart", 14.1], ["12-visit-morning", 15.3], ["13-visit-evening", 16.25], ["14-key-to-logo", 17.55], ["15-final-logo", 18.2]]) {
      await to(k);
      await p.waitForTimeout(1300);
      await p.screenshot({ path: `${out}/${device}-${name}.png` });
    }
  console.log(device, what, "ok");
}
await b.close();
