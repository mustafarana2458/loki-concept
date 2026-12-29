import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("crash", () => console.log("CRASH")); p.on("console", (m) => console.log(m.type(), m.text().slice(0, 200))); p.on("pageerror", (e) => console.log("pageerror", e.message));
const top = await b.newBrowserCDPSession(); await top.send("Target.setDiscoverTargets", { discover: true }); top.on("Target.targetCrashed", (e) => console.log("crash code", e.status, e.errorCode));
await p.addInitScript(() => addEventListener("webglcontextlost", (e) => console.log("lost", e.target.isConnected, e.target.width), true));
await p.goto(process.argv[2]); await p.waitForFunction(() => window.__siteReady); await p.waitForTimeout(1500);
for (let i = 0; i < 4; i++) for (const k of [1, 0]) {
  await p.evaluate((k) => scrollTo(0, k * 1e6), k); await p.waitForTimeout(2600);
  console.log(i, k, JSON.stringify(await p.evaluate(() => { const c = document.querySelector("[data-live] canvas"), s = document.querySelector("#story"); return { mode: s.dataset.mode, canvas: !!c, y: Math.round(scrollY), live: document.querySelector("[data-live]").style.cssText, still: document.querySelector("[data-still]").parentElement.style.visibility }; })));
}
// real losses
for (let i = 1; i < 4; i++) {
  await p.evaluate(() => { const c = document.querySelector("[data-live] canvas"); c?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); });
  for (const ms of [120, 2500]) { await p.waitForTimeout(ms); await p.screenshot({ path: `.cache/loss-${i}-${ms}.png` }); }
  console.log("loss", i, await p.evaluate(() => [document.querySelector("#story").dataset.mode, !!document.querySelector("[data-live] canvas")].join(" ")));
}
await b.close();
