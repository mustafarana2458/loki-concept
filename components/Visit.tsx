import { INSTAGRAM } from "./Cart";
import { Pic } from "./Wall";

/** From the brand's own profile; checked: it opens LOKI Coffee, DHA Phase 5, Lahore. */
const MAP = "https://maps.app.goo.gl/nBdKMGcZGXTCHUVJ7?g_st=ic";

export function Visit() {
  return (
    <section data-visit-scene aria-labelledby="visit-title" className="z-4 absolute inset-0 text-cream opacity-0">
      <div data-facade className="absolute will-change-transform">
        <Pic part="visit" pic="sets/{v}-facade" className="absolute inset-0 h-full w-full" />
        <canvas data-light width={624} height={240} className="absolute inset-0 h-full w-full mix-blend-multiply" aria-hidden="true" />
        <Pic part="visit" pic="key/plate" data-plate="visit" className="plate absolute" />
      </div>
      <div data-end-logo role="img" aria-label="LO-KI" className="logo absolute opacity-0" />
      <div data-visit-text data-go="visit" className="visit-text absolute px-5 text-center opacity-0">
        <h2 id="visit-title" className="title">DHA Phase 5, Lahore</h2>
        <p className="line mt-3">Mon to Sun, 9am to 2am</p>
        <div className="day" aria-hidden="true">
          <i data-day-dot><b data-clock>9:00 am</b></i>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <a href={MAP} target="_blank" rel="noopener noreferrer" className="cta">Google Maps<span className="sr-only"> (opens in a new tab)</span></a>
          <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="cta">Instagram<span className="sr-only"> (opens @lokicoffee.pk in a new tab)</span></a>
        </div>
      </div>
    </section>
  );
}
