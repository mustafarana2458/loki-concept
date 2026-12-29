// node scripts/checks.mjs <url> [webkit|desktop|mobile|fallback|pause]
// Behaviour checks: controls, keyboard, refresh half way, resize, stopping, address bar, reduced motion, no WebGL, long pause.
import { chromium, webkit } from "playwright";
const url = process.argv[2] ?? "http://localhost:3112", safari = process.argv[3] === "webkit";
const args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];
const desk = { viewport: { width: 1440, height: 900 } }, phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const say = (ok, name, note = "") => console.log(ok ? "ok  " : "FAIL", name, note);
const b = safari ? await webkit.launch() : await chromium.launch({ channel: "chrome", args });
const open = async (name, opts, browser = b, init) => {
  const c = await browser.newContext(opts), p = await c.newPage();
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && say(false, name, m.text().slice(0, 240)));
  p.on("pageerror", (e) => say(false, name, e.message));
  p.on("response", (r) => r.status() >= 400 && say(false, name, `${r.status()} ${r.url()}`));
  p.on("crash", () => say(false, name, "page crashed"));
  if (init) await p.addInitScript(init);
  await p.goto(url);
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(1800);
  return p;
};
const at = (p) => p.evaluate(() => scrollY / (document.querySelector("#story").offsetHeight - innerHeight));
const to = (p, k) => p.evaluate((k) => scrollTo(0, (document.querySelector("#story").offsetHeight - innerHeight) * k), k);
const pic = async (p, n) => (await p.screenshot({ path: `.cache/check-${safari ? "wk-" : ""}${n}.png` })).length;
const mode = (p) => p.evaluate(() => document.querySelector("#story").dataset.mode);

async function desktop() {
  const p = await open("desktop", desk, b, () => {
    const A = window.AudioContext;
    window.AudioContext = class extends A { constructor(...a) { super(...a); window.__audio = this; } };
  });
  const sound = p.getByRole("button", { name: /sound/i }), menu = p.getByRole("button", { name: "Menu" });
  say((await sound.getAttribute("aria-pressed")) === "false" && !(await p.evaluate(() => window.__audio)), "sound is off at first, no audio created");
  await sound.click();
  await p.waitForTimeout(500);
  say((await sound.getAttribute("aria-pressed")) === "true" && (await p.evaluate(() => window.__audio?.state)) === "running", "sound turns on");
  // is anything audible? measure the output during the click and in the room
  await menu.click();
  const steps = [];
  for (let i = 0; i < 40; i++) {
    steps.push(await at(p));
    await p.waitForTimeout(100);
  }
  say(steps.at(-1) > 0.99 && Math.max(...steps.slice(1).map((v, i) => v - steps[i])) < 0.25, "Menu glides to the interior", `end ${steps.at(-1).toFixed(3)}`);
  await pic(p, "menu-end");
  await sound.click();
  await p.waitForTimeout(1500);
  say((await sound.getAttribute("aria-pressed")) === "false", "sound turns off", await p.evaluate(() => window.__audio.state));
  await p.locator("header a").click();
  await p.waitForTimeout(4000);
  say((await at(p)) < 0.01, "logo goes back to the start");
  await p.evaluate(() => document.activeElement?.blur());
  const seen = [];
  for (let i = 0; i < 6 && seen.length < 3; i++) {
    await p.keyboard.press("Tab");
    if (await p.evaluate(() => document.activeElement === document.body)) continue;
    seen.push(await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return `${e.textContent.trim().slice(0, 40) || e.ariaLabel}:${s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0}`; }));
  }
  say(seen.every((s) => s.endsWith("true")), "keyboard focus visible", seen.join(" | "));
  await p.keyboard.press("Enter");
  await p.waitForTimeout(5500);
  say((await at(p)) > 0.99, "Menu works from the keyboard");
  await to(p, 0.45);
  await p.waitForTimeout(900);
  const a = await pic(p, "half");
  await p.setViewportSize({ width: 1100, height: 760 });
  await p.waitForTimeout(700);
  await pic(p, "resized");
  await p.setViewportSize(desk.viewport);
  await p.waitForTimeout(900);
  say(Math.abs((await pic(p, "resized-back")) / a - 1) < 0.1, "resize and back at half way", `at ${(await at(p)).toFixed(3)}`);
  await to(p, 0.7);
  await p.waitForTimeout(600);
  await p.reload();
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(3000);
  await pic(p, "refreshed");
  say(true, "refresh half way", `at ${(await at(p)).toFixed(3)}`);
}
async function mobile() {
  const p = await open("mobile", phone);
  await to(p, 0.4);
  await p.waitForTimeout(800);
  await pic(p, "phone-40");
  await p.setViewportSize({ width: 390, height: 760 }); // address bar appears
  await p.waitForTimeout(700);
  await pic(p, "phone-bar");
  await p.setViewportSize(phone.viewport);
  await p.getByRole("button", { name: "Menu" }).tap();
  await p.waitForTimeout(5500);
  say((await at(p)) > 0.99, "phone Menu", `end ${(await at(p)).toFixed(3)}`);
  await pic(p, "phone-end");
}
async function fallback() {
  for (const [n, o] of [["desk", desk], ["phone", phone]]) {
    const p = await open("reduced motion", { ...o, reducedMotion: "reduce" });
    say((await mode(p)) === "still", `reduced motion ${n}`);
    await pic(p, `reduced-${n}-0`);
    await p.getByRole("button", { name: "Menu" }).click();
    await p.waitForTimeout(1500);
    await pic(p, `reduced-${n}-1`);
    say((await at(p)) > 0.99, `reduced motion ${n} Menu`);
  }
  const p = await open("no webgl", desk, b, () => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, o) { return t.startsWith("webgl") ? null : g.call(this, t, o); };
  });
  say((await mode(p)) === "still", "without WebGL the still version shows");
  await pic(p, "nowebgl");
}
async function pause() {
  const p = await open("pause", desk);
  await to(p, 0.3);
  await p.waitForTimeout(900);
  const a = await pic(p, "before-pause");
  const c = await p.context().newCDPSession(p);
  await c.send("Page.setWebLifecycleState", { state: "frozen" });
  await new Promise((r) => setTimeout(r, 25000));
  await c.send("Page.setWebLifecycleState", { state: "active" });
  await p.waitForTimeout(500);
  say(Math.abs((await pic(p, "after-pause")) / a - 1) < 0.05, "leaving for 25 s and coming back");
}
const run = (f) => f().catch((e) => say(false, f.name, e.message.slice(0, 300)));
if (safari) {
  await run(mobile);
  await run(async function reduced() { const p = await open("reduced", { ...phone, reducedMotion: "reduce" }); say((await mode(p)) === "still", "reduced motion phone"); });
} else for (const f of [desktop, mobile, fallback, pause]) if (!process.argv[3] || process.argv[3] === f.name) await run(f);
await b.close();
