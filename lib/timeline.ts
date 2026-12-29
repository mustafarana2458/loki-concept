/** Where everything happens, in screens of scroll (one screen = the small viewport height). Phase 1 is 0 to SCREENS. */
export const TOTAL = 18.2;
/** The best moment of each section: Menu, #links, keyboard focus and reduced motion all go here. */
export const REST = { drinks: 4.3, desserts: 7.15, workshops: 10.0, movies: 10.95, cart: 14.1, visit: TOTAL } as const;
export type Place = keyof typeof REST;
/** Pictures are fetched shortly before a part starts and dropped again once it is well behind. */
export const PARTS = { cabinet: [2.25, 5.65], chest: [5.0, 9.6], night: [7.45, 12.1], cart: [11.15, 15.15], visit: [14.4, TOTAL + 1] } as const satisfies Record<string, readonly [number, number]>;
export type Part = keyof typeof PARTS;
export const T = {
  wallIn: [2.25, 2.95],
  keyCabinet: [2.85, 3.5],
  doors: [3.5, 4.0],
  down: [5.0, 5.65],
  keyDrawer: [5.55, 6.15],
  drawer: [6.15, 6.95],
  toSwitch: [7.45, 8.1],
  keySwitch: [8.0, 8.6],
  lightsDown: [8.56, 8.82],
  wallOut: [8.9, 9.5],
  beamOn: [9.3, 9.6],
  workshops: [9.55, 10.45],
  movies: [10.45, 11.3],
  zoom: [11.3, 12.05],
  draw: [11.95, 12.7],
  keyCart: [12.6, 13.2],
  real: [13.2, 13.45],
  lit: [13.4, 13.75],
  facadeIn: [14.45, 15.15],
  day: [15.15, 17.0],
  keyVisit: [16.45, 17.1],
  settle: [17.12, 17.8],
  logo: [17.75, 18.05],
} as const satisfies Record<string, readonly [number, number]>;
/** Reduced motion shows one still moment per section and changes between them behind a green veil. */
export const CALM: readonly (readonly [from: number, show: number])[] = [[2.7, REST.drinks], [5.7, REST.desserts], [8.5, REST.workshops], [10.45, REST.movies], [11.8, REST.cart], [15.2, REST.visit]];
