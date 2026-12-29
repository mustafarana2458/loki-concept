// node scripts/bake_key.mjs <url>  -> public/key/*.webp: the lock plate, the key turning in it, and the key becoming the logo
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("public/key", { recursive: true });
mkdirSync(".cache/key", { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 422, height: 844 } });
p.on("pageerror", (e) => console.log("pageerror", e.message));
p.on("console", (m) => m.type() === "error" && console.log(m.text()));
await p.addInitScript(() => (window.__lokiRender = true));
await p.goto(process.argv[2] ?? "http://localhost:3112");
await p.waitForFunction(() => window.__loki, null, { timeout: 40000 });
const all = await p.evaluate(() => window.__loki.key(190));
for (const [name, url] of Object.entries(all)) writeFileSync(`.cache/key/${name}.png`, Buffer.from(url.split(",")[1], "base64"));
await b.close();
execFileSync("python", ["-c", `
from PIL import Image; import os,glob
t=0
for f in sorted(glob.glob('.cache/key/*.png')):
    n=os.path.basename(f)[:-4]; im=Image.open(f); k={'p':1,'t':.66,'s':1}[n[0]]
    if k!=1: im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    o=f'public/key/{n}.webp'; im.save(o,quality=84,method=6,alpha_quality=90); t+=os.path.getsize(o)
print('key pictures KB',t//1024)`], { stdio: "inherit" });
