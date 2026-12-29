import { Cart } from "./Cart";
import { Night } from "./Night";
import { Visit } from "./Visit";
import { Wall } from "./Wall";

/** Everything after the interior, in one fixed stage. lib/journey.ts moves it. */
export function JourneyStage() {
  return (
    <div data-journey className="pointer-events-none sticky top-0 -mt-[100lvh] h-lvh overflow-clip">
      {/* in reading order for keyboard and screen readers; z-index puts them in depth order */}
      <Wall />
      <Night />
      <Cart />
      <Visit />
      <canvas data-key className="z-5 invisible absolute left-0 top-0 origin-top-left will-change-transform" aria-hidden="true" />
      <div data-calm-veil className="z-6 absolute inset-0 bg-deep opacity-0" />
    </div>
  );
}
