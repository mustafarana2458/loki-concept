// node scripts/wheel.mjs <url> [label] [option ...]  real mouse wheel, down and up; says where and how a crash happens
// options: hold, frames, corner (pointer off the scene), nogpu, dumps, rounds=N
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
const [url, label = "wheel", ...opt] = process.argv.slice(2), has = (o) => opt.includes(o), rounds = +(opt.find((o) => o.startsWith("rounds="))?.slice(7) ?? 1);
const dir = `${process.cwd()}/.cache/profile-${label}-${Date.now()}`;
mkdirSync(dir, { recursive: true });
const c = await chromium.launchPersistentContext(dir, { channel: "chrome", viewport: { width: 1440, height: 900 }, args: has("nogpu") ? ["--disable-gpu"] : ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"], ignoreDefaultArgs: ["--disable-breakpad"] });
const p = c.pages()[0] ?? (await c.newPage());
let at = 0, crashed = false, errors = 0;
p.on("crash", () => ((crashed = true), console.log(label, "PAGE CRASHED near", at.toFixed(2))));
p.on("pageerror", (e) => (errors++, console.log(label, "pageerror", e.message)));
await p.goto(url);
await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
await p.waitForTimeout(1000);
await p.mouse.move(has("corner") ? 3 : 700, has("corner") ? 890 : 400);
// hold: keeps a reference to the 3D canvas and reads its size every frame, like the first version of fps.mjs; frames: only counts frames
if (has("hold") || has("frames"))
  await p.evaluate((hold) => {
    window.__t = [];
    const c = document.querySelector("[data-live] canvas"), f = (n) => {
      window.__t.push([n, scrollY, hold ? c.width : 0]);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }, has("hold"));
let done = 0;
try {
  for (; done < rounds; done++)
    for (const dir of [1, -1]) {
      for (let i = 0; i < 900; i++) {
        await p.mouse.wheel(0, dir * 60);
        await p.waitForTimeout(32);
        if (i % 4 === 3) at = await p.evaluate(() => scrollY / document.querySelector("[data-svh]").clientHeight);
        if (i > 8 && (dir > 0 ? at > 18.19 : at < 0.01)) break;
      }
      await p.waitForTimeout(900);
    }
} catch (e) {
  if (!crashed) console.log(label, e.message.split("\n")[0]);
}
await new Promise((r) => setTimeout(r, 1500));
console.log(label, "rounds finished", done, "crashed", crashed, "errors", errors);
// what the browser itself says: exception code, address and module from its crash report
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${d}/${f.name}`) : [`${d}/${f.name}`])) : []);
for (const f of walk(`${dir}/Crashpad`).filter((f) => f.endsWith(".dmp"))) {
  const m = readFileSync(f), n = m.readUInt32LE(8), t = m.readUInt32LE(12), streams = Object.fromEntries(Array.from({ length: n }, (_, i) => [m.readUInt32LE(t + i * 12), m.readUInt32LE(t + i * 12 + 8)]));
  if (!streams[6]) continue;
  const x = streams[6] + 8, code = m.readUInt32LE(x).toString(16), addr = m.readBigUInt64LE(x + 16), mods = streams[4];
  let where = "?";
  for (let i = 0; i < m.readUInt32LE(mods); i++) {
    const o = mods + 4 + i * 108, base = m.readBigUInt64LE(o), size = BigInt(m.readUInt32LE(o + 8));
    if (addr >= base && addr < base + size) where = `${m.toString("utf16le", m.readUInt32LE(o + 20) + 4, m.readUInt32LE(o + 20) + 4 + m.readUInt32LE(m.readUInt32LE(o + 20))).split("\\").pop()}+0x${(addr - base).toString(16)}`;
  }
  const text = m.toString("latin1"), note = [...new Set(text.match(/(?:Check failed|FATAL|DCHECK|Out of memory|OOM)[ -~]{0,160}/gi) ?? [])].slice(0, 4);
  console.log(label, "report: exception", code, "at", where, note.join(" / "));
}
await c.close();
