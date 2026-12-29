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
const at = (p) => p.evaluate(() => scrollY / document.querySelector("[data-svh]").clientHeight);
const to = (p, k) => p.evaluate((k) => scrollTo(0, document.querySelector("[data-svh]").clientHeight * k), k);
const pic = async (p, n) => (await p.screenshot({ path: `.cache/check-${safari ? "wk-" : ""}${n}.png` })).length;
/** at() counts screens; Menu goes to the drinks */
const MENU = 4.3, END = 18.2, near = (v, w, d = 0.05) => Math.abs(v - w) < d;
const mode = (p) => p.evaluate(() => document.querySelector("#story").dataset.mode);

/** Choose every drink and compare the text that appears. */
async function drinks(p, how) {
  const got = [];
  for (const b of await p.locator("[data-drink]").all()) {
    await b[how]();
    await p.waitForTimeout(500);
    got.push([await b.getAttribute("aria-label"), (await b.getAttribute("aria-pressed")) === "true" && (await p.locator("[data-drink-text]").innerText()).startsWith(await b.getAttribute("aria-label"))]);
  }
  say(got.length === 5 && got.every((g) => g[1]), `every drink lights up (${how})`, got.map((g) => g[0]).join(", "));
}
async function links(p) {
  const l = await p.locator("a.cta").evaluateAll((a) => a.map((e) => [e.firstChild.textContent, e.href, e.target].join(" ")));
  say(l.length === 3 && l.every((t) => t.endsWith("_blank")) && l.filter((t) => t.includes("instagram.com/lokicoffee.pk")).length === 2 && l.some((t) => t.includes("maps.app.goo.gl")), "buttons go to Instagram and Google Maps", l.join(" | "));
}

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
  const took = steps.findIndex((v) => near(v, MENU, 0.03));
  say(near(steps.at(-1), MENU) && took < 26, "Menu jumps to the drinks", `end ${steps.at(-1).toFixed(2)} after ${(took * 0.1).toFixed(1)} s`);
  await drinks(p, "hover");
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
  say(near(await at(p), MENU), "Menu works from the keyboard");
  // Tab through everything that follows
  const stops = [];
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press("Tab");
    await p.waitForTimeout(1300);
    const e = await p.evaluate(() => {
      const e = document.activeElement, b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return e === document.body ? null : [e.ariaLabel || e.textContent.trim().slice(0, 24), !!hit && (e.contains(hit) || hit.contains(e))];
    });
    if (!e) break;
    stops.push([...e, (await at(p)).toFixed(1)].join(":"));
    if (e[0].startsWith("Instagram")) break;
  }
  say(stops.length === 8 && stops.every((s) => s.includes(":true:")), "Tab reaches 5 drinks and 3 buttons, all on screen", stops.join(" | "));
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press("End");
  await p.waitForTimeout(3000);
  say(near(await at(p), END), "End key reaches the final logo", `logo ${await p.evaluate(() => document.querySelector("[data-end-logo]").style.opacity)}`);
  await links(p);
  await pic(p, "end");
  await to(p, 13);
  await p.waitForTimeout(1500);
  await to(p, 1);
  await p.waitForTimeout(2500); // the live 3D comes back
  await p.waitForTimeout(900);
  const a = await pic(p, "half");
  await p.setViewportSize({ width: 1100, height: 760 });
  await p.waitForTimeout(700);
  await pic(p, "resized");
  await p.setViewportSize(desk.viewport);
  await p.waitForTimeout(900);
  say(Math.abs((await pic(p, "resized-back")) / a - 1) < 0.1, "resize and back at half way", `at ${(await at(p)).toFixed(3)}`);
  await to(p, 14.1);
  await p.waitForTimeout(600);
  await p.reload();
  await p.waitForFunction(() => window.__siteReady, null, { timeout: 40000 });
  await p.waitForTimeout(3000);
  await pic(p, "refreshed");
  say(near(await at(p), 14.1, 0.1) && (await p.evaluate(() => +document.querySelector("[data-cart-on]").style.opacity)) === 1, "refresh in the cart section", `at ${(await at(p)).toFixed(2)}`);
}
async function mobile() {
  const p = await open("mobile", phone);
  await to(p, 0.9);
  await p.waitForTimeout(800);
  await pic(p, "phone-40");
  await p.setViewportSize({ width: 390, height: 760 }); // address bar appears
  await p.waitForTimeout(700);
  await pic(p, "phone-bar");
  await p.setViewportSize(phone.viewport);
  await p.getByRole("button", { name: "Menu" }).tap();
  await p.waitForTimeout(5500);
  say(near(await at(p), MENU), "phone Menu", `end ${(await at(p)).toFixed(2)}`);
  await drinks(p, "tap");
  for (const u of [7.15, 10, 10.95, 14.1, 18.2, 9.2, 2.2, 0]) {
    await to(p, u);
    await p.waitForTimeout(1500);
    if (u === 14.1) say(await p.evaluate(() => getComputedStyle(document.querySelector("[data-cart-text]")).pointerEvents === "auto"), "cart button is live");
    if (u === 18.2) await links(p);
    await pic(p, `phone-${u}`);
  }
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
    say(near(await at(p), MENU), `reduced motion ${n} Menu`);
    for (const u of [7.15, 10, 10.95, 14.1, 18.2]) {
      await to(p, u);
      await p.waitForTimeout(1300);
      await pic(p, `reduced-${n}-${u}`);
    }
  }
  const p = await open("no webgl", desk, b, () => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, o) { return t.startsWith("webgl") ? null : g.call(this, t, o); };
  });
  say((await mode(p)) === "still", "without WebGL the still version shows");
  await pic(p, "nowebgl");
  for (const u of [2.2, 4.3, 7.15, 10, 14.1, 18.2]) {
    await to(p, u);
    await p.waitForTimeout(1500);
    await pic(p, `nowebgl-${u}`);
  }
}
async function pause() {
  const p = await open("pause", desk);
  await to(p, 10.95);
  await p.waitForTimeout(1500);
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
