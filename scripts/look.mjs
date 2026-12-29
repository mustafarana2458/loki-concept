// node scripts/look.mjs <url> <desktop|mobile|laptop> <u,u,...> [calm|nogl]  -> .cache/$OUT/<device>-<u>.png; u is the scroll position in screens
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [, , url, dev, list, how] = process.argv, phone = dev === "mobile";
const out = `.cache/${process.env.OUT ?? "look"}`;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: how === "nogl" ? ["--disable-gpu", "--disable-webgl", "--disable-webgl2", "--disable-3d-apis"] : ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : dev === "laptop" ? { width: 1536, height: 826 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: how === "calm" ? "reduce" : "no-preference" });
const p = await c.newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 200)));
p.on("requestfailed", (r) => !r.failure()?.errorText.includes("ABORTED") && console.log("failed", r.url()));
p.on("response", (r) => r.status() > 399 && console.log(r.status(), r.url()));
process.on("uncaughtException", async (e) => (console.log(e.message.split("\n")[0]), await b.close(), process.exit(1)));
await p.goto(url);
await p.waitForFunction(() => window.__siteReady, null, { timeout: 30000 });
await p.waitForTimeout(800);
for (const u of list.split(",").map(Number)) {
  await p.evaluate((v) => window.scrollTo(0, v * document.querySelector("[data-svh]").clientHeight), u);
  await p.waitForTimeout(1000);
  await p.screenshot({ path: `${out}/${dev}${how ? "-" + how : ""}-${u.toFixed(2)}.png` });
}
await b.close();
