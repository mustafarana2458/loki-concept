// node scripts/fps.mjs <baseUrl> -> frame rate of the hero and interior pages, one at a time on the real GPU
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3112";
const sizes = { "desktop 1x": { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, "desktop 2x": { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, "phone-size": { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } };
for (const run of [1, 2]) {
  const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  for (const scene of ["key", "interior"])
    for (const [size, opt] of Object.entries(sizes)) {
      const p = await b.newPage(opt);
      await p.goto(`${base}/stills/${scene}`);
      await p.waitForFunction(() => window.__stillReady, null, { timeout: 40000 });
      await p.waitForTimeout(1500);
      const r = await p.evaluate(
        () =>
          new Promise((done) => {
            const t = [], c = document.querySelector("canvas"), gl = c.getContext("webgl2"), i = gl.getExtension("WEBGL_debug_renderer_info");
            const f = (now) => {
              t.push(now);
              if (now - t[0] < 5000) return requestAnimationFrame(f);
              const d = t.slice(1).map((x, k) => x - t[k]).sort((a, b) => a - b);
              done({ fps: +((1000 * d.length) / (now - t[0])).toFixed(1), p95ms: +d[(d.length * 0.95) | 0].toFixed(1), canvas: `${c.width}x${c.height}`, gpu: gl.getParameter(i.UNMASKED_RENDERER_WEBGL) });
            };
            requestAnimationFrame(f);
          }),
      );
      console.log(run, scene, size, JSON.stringify(r));
      await p.close();
    }
  await b.close();
}
