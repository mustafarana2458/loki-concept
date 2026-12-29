"use client";
import { useState } from "react";
import { DRINKS } from "@/lib/menu";

type Img = { part: string; pic: string; className?: string } & React.ImgHTMLAttributes<HTMLImageElement>;
/** The picture address is filled in by lib/journey.ts just before it is needed. */
// eslint-disable-next-line @next/next/no-img-element
export const Pic = ({ part, pic, alt = "", className = "", ...rest }: Img) => <img data-part={part} data-pic={pic} alt={alt} decoding="async" draggable={false} className={`pic ${className}`} {...rest} />;

/** Drinks in the cabinet, desserts in the chest, and the switch that turns the lights down. */
export function Wall() {
  const [lit, setLit] = useState(2);
  const drink = DRINKS[lit];
  return (
    <div data-wall-scene className="z-3 absolute left-0 top-0 text-deep opacity-0 will-change-transform">
      <Pic part="chest" pic="sets/{v}-lower-a" data-wall="lower-a" className="absolute" />
      <Pic part="chest" pic="sets/{v}-lower-b" data-wall="lower-b" className="absolute" />
      <Pic part="cabinet" pic="sets/{v}-upper" data-wall="upper" className="absolute" />
      <div data-tint className="tint absolute" style={{ backgroundColor: `color-mix(in srgb, ${drink.light} 50%, white)` }} />

      <section aria-labelledby="drinks-title" data-go="drinks">
        <h2 id="drinks-title" className="sr-only">Drinks</h2>
        <div data-cabinet className="absolute">
          <div data-drinks>
            {DRINKS.map((d, i) => (
              <button
                key={d.id}
                type="button"
                data-drink={d.id}
                aria-pressed={i === lit}
                aria-label={d.name}
                className="drink absolute"
                style={{ "--light": d.light } as React.CSSProperties}
                onPointerEnter={(e) => e.pointerType === "mouse" && setLit(i)}
                onFocus={() => setLit(i)}
                onClick={() => setLit(i)}
              >
                <i className="halo" />
                <i className="stand" />
                <Pic part="cabinet" pic={`menu/${d.id}`} className="h-full w-full" />
              </button>
            ))}
          </div>
          <div data-cabinet-shade className="pointer-events-none absolute inset-0 bg-[#160a04]" />
          {(["l", "r"] as const).map((side) => (
            <div key={side} data-door={side} className={`door ${side}`}>
              <div className="face"><Pic part="cabinet" pic="sets/{v}-doors" /></div>
              <div className="face back"><Pic part="cabinet" pic="sets/{v}-doors" /></div>
              {side === "r" && <Pic part="cabinet" pic="key/plate" data-plate="door" className="plate absolute" />}
            </div>
          ))}
        </div>
        <div data-drink-text className="absolute px-5 text-center" aria-live="polite">
          <p key={drink.id} className="swap">
            <span className="title block">{drink.name}</span>
            <span className="line mt-3 block md:mt-4">{drink.line}</span>
          </p>
        </div>
      </section>

      <section aria-labelledby="desserts-title">
        <div data-dessert-text className="absolute px-5 text-center">
          <h2 id="desserts-title" className="title">Artisan <span className="accent">desserts.</span></h2>
        </div>
        <div data-clip className="absolute overflow-clip">
          <div data-under className="under absolute" />
          <div data-drawer className="absolute will-change-transform">
            <Pic part="chest" pic="sets/{v}-drawer" className="absolute inset-0 h-full w-full" />
            <div data-sweet="croissants" className="sweet absolute"><i /><Pic part="chest" pic="menu/croissants" alt="A plain croissant and one with sliced almonds" className="h-full w-full" /></div>
            <div data-sweet="topped" className="sweet absolute"><i /><Pic part="chest" pic="menu/topped" alt="A croissant with a crunchy topping" className="h-full w-full" /></div>
            <Pic part="chest" pic="key/plate" data-plate="drawer" className="plate absolute" />
          </div>
          <div data-lip className="lip absolute" />
        </div>
      </section>
      <Pic part="chest" pic="key/plate" data-plate="wall" className="plate absolute" />
      <div data-wall-night className="pointer-events-none absolute bg-[#0a0603] opacity-0" />
    </div>
  );
}
