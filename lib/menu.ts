/** Names and descriptions come from the brand's own menu and posts. h: height on the shelf in screen heights, before `k`. */
export type Drink = { id: string; name: string; line: string; light: string; size: readonly [number, number]; h: number };
export const DRINKS: readonly Drink[] = [
  { id: "taro", name: "Iced Taro", line: "Meet taro. Stay obsessed.", light: "#b99bf2", size: [454, 722], h: 0.228 },
  { id: "latte", name: "Latte", line: "Rich espresso, silky milk, and a smooth finish.", light: "#8cc9a8", size: [366, 506], h: 0.168 },
  { id: "strawberry", name: "Strawberry Matcha", line: "Sweet sips. Slow moments.", light: "#ffaaa4", size: [434, 618], h: 0.198 },
  { id: "matcha", name: "Matcha", line: "Matcha over milk and ice.", light: "#bdd56e", size: [566, 652], h: 0.173 },
  { id: "iced", name: "Iced Latte", line: "Espresso and milk over ice, with a cream top.", light: "#ffb45e", size: [582, 656], h: 0.169 },
];
/** Middle of each drink and the shelf it stands on. */
export const SHELF = {
  desktop: { k: 1.16, base: 0.013, at: [[-0.425, 0], [-0.222, 0], [-0.018, 0], [0.198, 0], [0.418, 0]] },
  mobile: { k: 0.84, base: 0.01, at: [[-0.122, 1], [0.004, 1], [0.122, 1], [-0.085, 0], [0.085, 0]] },
} as const;
