/** Repeatable random numbers, so live and pre-rendered frames always match. */
export function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
