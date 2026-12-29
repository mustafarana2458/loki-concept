/** A short run of pictures played by position. Files stay compressed; only the ones around the current position are decoded. */
export function createFrames(urls: string[], reach = 4) {
  const files: (Blob | null)[] = urls.map(() => null), ready = new Map<number, ImageBitmap>(), busy = new Set<number>();
  let want = 0, dead = false, loading: Promise<void> | null = null;
  const decode = (i: number) => {
    if (i < 0 || i >= urls.length || ready.has(i) || busy.has(i) || !files[i]) return;
    busy.add(i);
    createImageBitmap(files[i]!).then(
      (b) => {
        busy.delete(i);
        if (dead || Math.abs(i - want) > reach + 2) b.close();
        else ready.set(i, b);
      },
      () => busy.delete(i),
    );
  };
  return {
    load() {
      let next = 0;
      const pull = async (): Promise<void> => {
        const i = next++;
        if (i >= urls.length || dead) return;
        for (let tries = 0; tries < 3 && !files[i]; tries++)
          try {
            const r = await fetch(urls[i]);
            if (r.ok) files[i] = await r.blob();
          } catch {
            await new Promise((r) => setTimeout(r, 500));
          }
        return pull();
      };
      return (loading ??= Promise.all([pull(), pull(), pull(), pull()]).then(() => {}));
    },
    /** Decoded picture nearest to position i, or null. */
    at(i: number) {
      want = i;
      for (let d = 0; d <= reach; d++) {
        decode(i + d);
        decode(i - d);
      }
      let best = -1;
      for (const [k, b] of ready)
        if (Math.abs(k - i) > reach + 2) {
          b.close();
          ready.delete(k);
        } else if (best < 0 || Math.abs(k - i) < Math.abs(best - i)) best = k;
      return best < 0 ? null : { i: best, image: ready.get(best)! };
    },
    rest() {
      ready.forEach((b) => b.close());
      ready.clear();
    },
    close() {
      dead = true;
      this.rest();
    },
  };
}
export type Frames = ReturnType<typeof createFrames>;
