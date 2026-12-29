// node scripts/bake_env.mjs <url>  -> public/env/{studio,room}.webp, the two reflection maps (lossless)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("public/env", { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 422, height: 844 } });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.addInitScript(() => (window.__lokiRender = true));
await p.goto(process.argv[2] ?? "http://localhost:3112");
await p.waitForFunction(() => window.__loki, null, { timeout: 40000 });
const maps = await p.evaluate(() => window.__loki.bake());
for (const [name, url] of Object.entries(maps)) {
  writeFileSync(`.cache/env-${name}.png`, Buffer.from(url.split(",")[1], "base64"));
  execFileSync("python", ["-c", `from PIL import Image;im=Image.open('.cache/env-${name}.png').convert('RGB');im.save('public/env/${name}.webp',lossless=True,method=6);print('${name}',im.size)`], { stdio: "inherit" });
}
await b.close();
