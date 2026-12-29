// node scripts/cycles.mjs <url> <phone|desktop> [cycles=20] [rest]
// rest: stops 1.4 s at both ends, so the live 3D is unloaded and loaded again in every cycle
// Crash test: one page, scrolled from top to bottom and back again and again. Reports crashes, errors, lost graphics contexts, stuck scenes and memory.
import { chromium } from "playwright";
const [url = "http://localhost:3112", name = "desktop", count = "20", rest] = process.argv.slice(2), phone = name === "phone";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
let crashed = 0, errors = 0, n = 0;
p.on("crash", () => (crashed++, console.log(name, "PAGE CRASHED")));
b.on("disconnected", () => {
  if (!done) console.log(name, "BROWSER CLOSED UNEXPECTEDLY");
});
p.on("pageerror", (e) => (errors++, console.log(name, "pageerror", e.message)));
p.on("console", (m) => ["error", "warning"].includes(m.type()) && (errors++, console.log(name, m.type(), m.text().slice(0, 200))));
await p.addInitScript(() => {
  window.__lost = 0;
  addEventListener("webglcontextlost", (e) => e.target.isConnected && window.__lost++, true);
});
let done = false;
const top = await b.newBrowserCDPSession();
await top.send("Target.setDiscoverTargets", { discover: true });
top.on("Target.targetCrashed", (e) => console.log(name, "crash code", e.status, e.errorCode, "in cycle", n + 1));
await p.goto(url);
await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
await p.waitForTimeout(1000);
const cdp = await p.context().newCDPSession(p);
const memory = async () => {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  return Math.round(usedSize / 1e6);
};
const start = await memory();
const line = [];
let stuck = 0, swaps = 0;
try {
  for (; n < +count && !crashed; n++) {
    const r = await p.evaluate(async ([ms, hold]) => {
      const el = document.querySelector("#story"), max = el.offsetHeight - innerHeight, seen = {}, go = (from, to) => new Promise((res) => {
        const t0 = performance.now(), f = () => {
          const k = Math.min(1, (performance.now() - t0) / ms);
          scrollTo(0, from + (to - from) * k);
          if (k < 1) requestAnimationFrame(f);
          else res();
        };
        f();
      });
      let swaps = 0, was = null;
      const watch = setInterval(() => {
        const c = document.querySelector("[data-live] canvas");
        if (was !== null && !!c !== was) swaps++;
        was = !!c;
      }, 100);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await go(0, max);
      await wait(hold);
      seen.end = +document.querySelector("[data-end-logo]").style.opacity;
      await go(max, 0);
      await wait(hold);
      seen.hero = +document.querySelector("[data-hero-copy]").style.opacity;
      clearInterval(watch);
      seen.swaps = swaps;
      return seen;
    }, [n % 2 ? 1500 : 2600, rest ? 1400 : 450]);
    swaps += r.swaps;
    if (r.end < 0.95 || r.hero < 0.95) {
      stuck++;
      line.push(`cycle ${n + 1}: end logo ${r.end}, hero ${r.hero}`);
    }
  }
} catch (e) {
  console.log(name, "stopped in cycle", n + 1, e.message.split("\n")[0]);
}
if (!crashed) console.log(`${name}: ${n} cycles, crashes ${crashed}, errors ${errors}, contexts lost ${await p.evaluate(() => window.__lost)}, 3D unloaded or reloaded ${swaps} times, not settled ${stuck}${line.length ? ` (${line.join("; ")})` : ""}, memory ${start} -> ${await memory()} MB`);
done = true;
await b.close();
