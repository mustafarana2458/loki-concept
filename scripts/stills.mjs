// node scripts/stills.mjs <baseUrl> [scene ...]  -> review/round-2/*.png, real GPU, one browser per shot, in parallel
import { chromium } from "playwright";
const [base = "http://localhost:3000", ...only] = process.argv.slice(2);
const sizes = { desktop: [1440, 900, 2, false], mobile: [390, 844, 2, true] };
const jobs = (only.length ? only : ["key", "interior", "enter", "inside", "glimpse"]).flatMap((s) => Object.keys(sizes).map((d) => [s, d]));
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
await Promise.all(
  jobs.map(async ([s, d]) => {
    const [width, height, deviceScaleFactor, hasTouch] = sizes[d];
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch });
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(s, d, m.type(), m.text().slice(0, 300)));
    p.on("pageerror", (e) => console.log(s, d, "pageerror", e.message));
    await p.goto(`${base}/stills/${s}`);
    await p.waitForFunction(() => window.__stillReady, null, { timeout: 40000 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `review/round-2/${s}-${d}.png` });
    console.log("ok", s, d);
  }),
);
await b.close();
