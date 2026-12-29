/** Repeatable random numbers, so live and pre-rendered frames always match. */
export function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Advance a shader clock from real time; never from the canvas clock, which resets on pause. */
export function tick(clock: { value: number }) {
  clock.value = performance.now() / 1000;
}
