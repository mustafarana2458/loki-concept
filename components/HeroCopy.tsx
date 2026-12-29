"use client";
import { useState } from "react";
import Image from "next/image";

/** Real header and hero text. Menu and Scroll get their targets once the scroll build is approved. */
export function HeroCopy() {
  const [sound, setSound] = useState(false);
  return (
    <div className="pointer-events-none fixed inset-0 z-10 text-cream">
      <header className="flex items-center justify-between px-5 pt-5 md:px-10 md:pt-8">
        <Image src="/brand/logo.svg" alt="LO-KI Coffee" width={531} height={103} priority unoptimized className="h-auto w-[104px] md:w-[132px]" />
        <nav className="pointer-events-auto flex items-center gap-1 md:gap-3" aria-label="Main">
          <button type="button" aria-pressed={sound} onClick={() => setSound((s) => !s)} className="btn">
            <span className="sr-only">Sound </span>
            <svg viewBox="0 0 20 14" className="h-3.5 w-5" aria-hidden="true">
              {[4, 8, 12, 16].map((x, i) => (
                <line key={x} x1={x} x2={x} y1={sound ? [4, 1, 3, 5][i] : 6.4} y2={sound ? [10, 13, 11, 9][i] : 7.6} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              ))}
            </svg>
            <span aria-hidden="true">{sound ? "On" : "Off"}</span>
          </button>
          <button type="button" className="btn">Menu</button>
        </nav>
      </header>
      <section id="hero" className="absolute inset-x-5 bottom-[74px] md:inset-x-10 md:bottom-12" aria-labelledby="hero-title">
        <h1 id="hero-title" className="text-[27px] leading-[1.1] font-light tracking-[-0.03em] md:text-[clamp(40px,4vw,64px)]">
          Keeping it <span className="accent">lo-ki.</span>
        </h1>
        <p className="mt-3 text-[11px] font-light tracking-[0.02em] opacity-85 md:mt-4 md:text-[14px]">Specialty Coffee / Artisan Desserts</p>
      </section>
      <p className="absolute bottom-5 left-5 flex items-center gap-3 text-[10px] font-light tracking-[0.06em] opacity-80 md:bottom-12 md:left-auto md:right-10">
        <span className="block h-7 w-px bg-current" aria-hidden="true" />
        Scroll
      </p>
    </div>
  );
}
