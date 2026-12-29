import marks from "./passage.json";

/** Pre-rendered phone frames of the lock passage. Files stay compressed; only a few around the scroll position are decoded. */
export function createPassage(canvas: HTMLCanvasElement) {
  const n = marks.length, files: (Blob | null)[] = marks.map(() => null), ready = new Map<number, ImageBitmap>(), busy = new Set<number>();
  const g = canvas.getContext("2d", { alpha: false })!;
  let want = 0, dead = false, last = "";
  // coarse pass first, so the passage works early on slow connections
  const order = [0, n - 1, ...[4, 2, 1].flatMap((s) => marks.map((_, i) => i).filter((i) => i % s === 0))].filter((v, i, a) => a.indexOf(v) === i);
  const near = (i: number, r: number) => Math.abs(i - want) <= r;
  function decode(i: number) {
    if (i < 0 || i >= n || ready.has(i) || busy.has(i) || !files[i]) return;
    busy.add(i);
    createImageBitmap(files[i]!).then(
      (b) => {
        busy.delete(i);
        if (dead || !near(i, 12)) return b.close();
        ready.set(i, b);
      },
      () => busy.delete(i),
    );
  }
  const paint = (b: ImageBitmap, alpha: number) => {
    const { width: w, height: h } = canvas, s = Math.max(w / b.width, h / b.height);
    g.globalAlpha = alpha;
    g.drawImage(b, (w - b.width * s) / 2, (h - b.height * s) / 2, b.width * s, b.height * s);
  };
  const closest = (i: number) => {
    let best = -1;
    for (const k of ready.keys()) if (best < 0 || Math.abs(k - i) < Math.abs(best - i)) best = k;
    return best;
  };
  return {
    /** Resolves when enough frames are here to scroll through. */
    load() {
      let next = 0, done = 0;
      return new Promise<void>((resolve) => {
        const pull = async (): Promise<void> => {
          const i = order[next++];
          if (i === undefined || dead) return;
          for (let tries = 0; tries < 3 && !files[i]; tries++)
            try {
              const r = await fetch(`/passage/${String(i).padStart(2, "0")}.webp`);
              if (r.ok) files[i] = await r.blob();
            } catch {
              await new Promise((r) => setTimeout(r, 600));
            }
          if (++done === 16) resolve();
          return pull();
        };
        for (let k = 0; k < 5; k++) void pull();
      });
    },
    resize(w: number, h: number) {
      canvas.width = w;
      canvas.height = h;
      last = "";
    },
    /** rest: 0 while scrolling, 1 at rest, when the picture settles on one frame so nothing looks double. Returns false while nothing can be shown yet. */
    draw(p: number, rest: number) {
      let i = 0;
      while (i < n - 2 && p >= marks[i + 1]) i++;
      const exact = Math.min(1, Math.max(0, (p - marks[i]) / (marks[i + 1] - marks[i]))), t = exact + (Math.round(exact) - exact) * rest;
      want = i;
      for (let d = 0; d <= 8; d++) {
        decode(i + d);
        decode(i - d);
      }
      for (const [k, b] of ready)
        if (!near(k, 12)) {
          b.close();
          ready.delete(k);
        }
      const a = ready.get(i), b = ready.get(i + 1);
      if (a && (b || t === 0)) {
        const id = `${i}/${t.toFixed(3)}`;
        if (id === last) return true;
        last = id;
        if (t < 1) paint(a, 1);
        if (b && t > 0) paint(b, t);
        return true;
      }
      const c = closest(i);
      if (c < 0) return last !== "";
      if (last !== `~${c}`) paint(ready.get(c)!, 1);
      last = `~${c}`;
      return true;
    },
    close() {
      dead = true;
      ready.forEach((b) => b.close());
      ready.clear();
    },
  };
}
