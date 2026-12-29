// node scripts/fps.mjs <url> [desktop2x|desktop1x|phone ...]
// Frame rate while really scrolling (wheel on desktop, page scroll on phones): slow down, slow up, fast down, fast up. Slow frames are listed with their place in screens (see lib/timeline.ts).
import { chromium } from "playwright";
const [url = "http://localhost:3112", ...only] = process.argv.slice(2);
const sizes = {
  desktop2x: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  desktop1x: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
};
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
sizes.laptop = { viewport: { width: 1536, height: 826 }, deviceScaleFactor: 2.5 };
let where = 0;
const top = await b.newBrowserCDPSession();
await top.send("Target.setDiscoverTargets", { discover: true });
top.on("Target.targetCrashed", (e) => console.log("crash code", e.status, e.errorCode));
for (const name of only.length ? only : Object.keys(sizes)) {
  const p = await b.newPage(sizes[name]);
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(name, m.type(), m.text().slice(0, 200)));
  p.on("pageerror", (e) => console.log(name, "pageerror", e.message));
  p.on("crash", () => console.log(name, "PAGE CRASHED near", (where / 900).toFixed(2)));
  await p.goto(url);
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(1800);
  await p.evaluate(() => {
    window.__t = [];
    const f = (n) => {
      window.__t.push([n, scrollY, document.querySelector("[data-live] canvas")?.width ?? 0]);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const max = await p.evaluate(() => document.querySelector("#story").offsetHeight - innerHeight);
  const report = async (label) => {
    const t = await p.evaluate(() => window.__t.splice(0));
    const d = t.slice(1).map((x, i) => x[0] - t[i][0]).sort((x, y) => x - y), n = d.length;
    const slow = t.slice(1).map((x, i) => [x[0] - t[i][0], ((18.2 * x[1]) / max).toFixed(1)]).filter((x) => x[0] > 34).slice(0, 9).map((x) => `${x[0].toFixed(0)}ms@${x[1]}`).join(" ");
    const low = d.slice(Math.floor(n * 0.95)), sumLow = low.reduce((x, y) => x + y, 0);
    console.log(`${name.padEnd(10)} ${label.padEnd(10)} avg ${((1000 * n) / (t.at(-1)[0] - t[0][0])).toFixed(1)} fps | slowest 5% ${((1000 * low.length) / sumLow).toFixed(0)} fps | worst frame ${d.at(-1).toFixed(0)} ms | canvas ${t.at(-1)[2]} | at ${Math.round((100 * t.at(-1)[1]) / max)}%${slow && ` | slow: ${slow}`}`);
  };
  await p.mouse.move(700, 400).catch(() => {});
  await p.evaluate(() => void window.__t.splice(0));
  await p.waitForTimeout(1500);
  await report("idle hero");
  for (const [label, dir, ms] of [["slow down", 1, 17000], ["slow up", -1, 13000], ["fast down", 1, 3000], ["fast up", -1, 3000]]) {
    if (name === "phone")
      await p.evaluate(([dir, ms, max]) => new Promise((done) => {
        const t0 = performance.now(), f = () => {
          const k = Math.min(1, (performance.now() - t0) / ms), e = k * k * (3 - 2 * k);
          scrollTo(0, max * (dir > 0 ? e : 1 - e));
          if (k < 1) requestAnimationFrame(f);
          else done();
        };
        f();
      }), [dir, ms, max]);
    else {
      // wheel notches at a steady pace until the end is reached
      const dpr = sizes[name].deviceScaleFactor, step = ((max / 0.9) * 40 * dpr) / ms;
      let y = 0;
      for (let i = 0; i < 900; i++) {
        await p.mouse.wheel(0, dir * step);
        await p.waitForTimeout(32);
        if (i % 4 === 3 && ((y = where = await p.evaluate(() => scrollY)), dir > 0 ? y > max - 3 : y < 3)) break;
      }
    }
    await p.waitForTimeout(700);
    await report(label);
  }
  await p.close();
}
await b.close();
