// node scripts/passage.mjs <url>
// Renders the lock passage for phones from the live scene: 60 portrait frames, spaced so each step moves the picture equally.
// The first frame is the still moment after the click (HOLD), the second the same view as the camera sets off (A).
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:3112", N = 60, HOLD = 0.582, A = 0.625, B = 0.976, tmp = ".cache/passage";
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const open = async (scale) => {
  const p = await b.newPage({ viewport: { width: 422, height: 844 }, deviceScaleFactor: scale });
  p.on("pageerror", (e) => console.log("pageerror", e.message));
  await p.addInitScript(() => (window.__lokiRender = true));
  await p.goto(url);
  await p.waitForFunction(() => window.__loki, null, { timeout: 40000 });
  return p;
};
const p = await open(1.849);
// how much the picture changes between neighbouring moments
const cost = await p.evaluate(([A, B]) => {
  const n = 360, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  c.width = 84;
  c.height = 168;
  let last = null;
  return Array.from({ length: n + 1 }, (_, i) => {
    g.drawImage(window.__loki.set(A + ((B - A) * i) / n), 0, 0, 84, 168);
    const d = g.getImageData(0, 0, 84, 168).data;
    let s = 0;
    if (last) for (let k = 0; k < d.length; k++) s += Math.abs(d[k] - last[k]);
    last = d;
    return s / d.length;
  });
}, [A, B]);
const floor = cost.reduce((a, v) => a + v, 0) / cost.length / 3, sum = [];
cost.reduce((a, v, i) => (sum[i] = a + (i ? v + floor : 0)), 0);
const marks = Array.from({ length: N - 1 }, (_, k) => {
  const want = (sum.at(-1) * k) / (N - 2);
  let i = sum.findIndex((v) => v >= want - 1e-9);
  const t = i ? (want - sum[i - 1]) / (sum[i] - sum[i - 1]) : 0;
  return +(A + ((B - A) * (i ? i - 1 + t : 0)) / (sum.length - 1)).toFixed(5);
});
marks.unshift(HOLD);
marks[N - 1] = B;
const shot = async (page, i) => writeFileSync(`${tmp}/${String(i).padStart(2, "0")}.png`, Buffer.from((await page.evaluate((v) => window.__loki.set(v).toDataURL("image/png"), marks[i])).split(",")[1], "base64"));
for (let i = 0; i < N - 1; i++) await shot(p, i);
const fine = await open(2); // the frame people rest on is sharper
await shot(fine, N - 1);
await b.close();
writeFileSync("lib/passage.json", JSON.stringify(marks));
execFileSync("python", ["-c", `
from PIL import Image; import os; from concurrent.futures import ThreadPoolExecutor as T
os.makedirs('public/passage',exist_ok=True)
def f(i):
    im=Image.open(f'${tmp}/{i:02d}.png').convert('RGB'); o=f'public/passage/{i:02d}.webp'; q=80 if i<${N - 1} else 86; im.save(o,quality=q,method=6); return os.path.getsize(o),im.size
r=list(T(8).map(f,range(${N}))); print('frames',len(r),'total %.2f MB'%(sum(a for a,_ in r)/1e6),'largest',max(r)[0]//1024,'KB',r[0][1],r[-1][1])
`], { stdio: "inherit" });
