import { Pic } from "./Wall";

/** Lines are drawn one after another as --t goes from 0 to 1. */
const Ink = ({ d, i }: { d: string; i: number }) => <path d={d} pathLength={1} className="ink" style={{ "--i": i } as React.CSSProperties} />;
const ring = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
const Art = ({ name, lines, children }: { name: string; lines: string[]; children?: React.ReactNode }) => (
  <svg data-art={name} viewBox="-50 0 100 140" className="absolute" fill="none" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" aria-hidden="true">
    {lines.map((d, i) => <Ink key={d} d={d} i={i / lines.length} />)}
    {children}
  </svg>
);

const WORKSHOPS = [
  // pitcher, tilted
  "M12 10.5L30 23.2C26.2 32 22.6 38.2 16.4 46.6L-4.6 31.9C2 23.4 6.6 17 10 9.6",
  "M12 10.5L30 23.2", "M10 9.6C4 13-4 17-10.5 21.5L2 25.6", "M28.4 27.4C39 33 33 49 20.4 41",
  // the pour
  "M-10.5 21.5C-12.6 28-11.6 40-11 54", "M-9 23C-10.6 30-9.4 40-9 53",
  // cup and saucer
  ring(-10, 56, 17, 4.6), "M-27 56C-27 69-20 75.5-10 75.5C0 75.5 7 69 7 56", "M6.6 60C15 58.5 14.5 70 3.4 69.6", ring(-10, 77.5, 21, 3.4),
  "M-10 59.4C-15 57-16.4 54.6-13.4 54C-11.6 53.7-10.4 54.7-10 55.4C-9.6 54.7-8.4 53.7-6.6 54C-3.6 54.6-5 57-10 59.4",
  // portafilter and beans
  "M-17 95H7V98.500H-17Z", "M-15.500 98.500C-15.500 107-12.500 109-9 109H-1C2.500 109 5.500 107 5.500 98.500", "M7 96.700H11M11 94.600H20C22.600 94.600 22.600 98.800 20 98.800H11Z", "M-8.500 109V113.500M-1.500 109V113.500",
  "M-24 124C-27 119-22 113-18.500 114.500C-15 117-18.500 125-24 124ZM-23 123C-22.500 119-19.500 119-19.500 115",
  "M24 124C27 119 22 113 18.500 114.500C15 117 18.500 125 24 124ZM23 123C22.500 119 19.500 119 19.500 115",
];
const BULBS = [[-22, 19.4], [-11, 23.2], [0, 24.5], [11, 23.2], [22, 19.4]];
const MOVIES = [
  "M-33 14C-18 27 18 27 33 14", ...BULBS.map(([x, y]) => ring(x, y + 1.7, 1.7)),
  // screen
  "M-31 31H31V62H-31Z", "M-28 34H28V59H-28Z",
  "M4 39.500A8 8 0 1 0 8 52.500A9.500 9.500 0 0 1 4 39.500", "M-16 41V45M-18 43H-14", "M18 40V43M16.500 41.500H19.500", "M-14 51V53.400M-15.200 52.200H-12.800",
  // floor cushions
  "M-23 70.500C-24.600 74-24.600 76.500-23 79.500C-17 80.800-9 80.800-3 79.500C-1.600 76.500-1.600 74-3 70.500C-9 69.200-17 69.200-23 70.500Z",
  "M3 70.500C1.600 74 1.600 76.500 3 79.500C9 80.800 17 80.800 23 79.500C24.600 76.500 24.600 74 23 70.500C17 69.200 9 69.200 3 70.500Z",
  // a cup to take to your seat
  "M-9 101H9L6.500 125H-6.500Z", "M-10.500 97.500H10.500V101H-10.500Z", "M-8 97.500L-7 94.500H7L8 97.500", "M-8.200 108.500H8.200M-7.200 118H7.200",
];

/** The dark cafe with the keyhole projection. */
export function Night() {
  return (
    <div data-night-scene className="z-2 invisible absolute inset-0 text-cream">
      <div data-hole className="absolute bg-[#1b140b]" />
      <div data-screen className="screen absolute">
        <Art name="workshops" lines={WORKSHOPS} />
        <div data-screen-film className="film absolute inset-0" />
        <Art name="movies" lines={MOVIES} />
      </div>
      <div data-room className="absolute will-change-transform">
        <Pic part="night" pic="sets/{v}-night-beam" className="absolute inset-0 h-full w-full" />
        <Pic part="night" pic="sets/{v}-night-lit" data-room-lit="" className="absolute inset-0 h-full w-full" />
      </div>
      <div data-beam className="beam pointer-events-none absolute" />
      <section aria-labelledby="workshops-title">
        <div data-night-text="workshops" className="night-text absolute opacity-0">
          <h2 id="workshops-title" className="title">Workshops</h2>
          <p className="line mt-3 md:mt-4">Learn something new over coffee.</p>
        </div>
      </section>
      <section aria-labelledby="movies-title">
        <div data-night-text="movies" className="night-text absolute opacity-0">
          <h2 id="movies-title" className="title">Movie nights</h2>
          <p className="line mt-3 md:mt-4">Big screen, floor cushions, lights down.</p>
        </div>
      </section>
    </div>
  );
}
