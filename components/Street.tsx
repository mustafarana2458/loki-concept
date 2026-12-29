/** Lahore at night as three pre-rendered layers, plus a few small lights that drive along the road. */
const LIGHTS = [
  // foot of the lane in picture heights from the centre, colour, seconds, start offset, away from us?
  [-0.6, "w", 5.2, 0, false],
  [-0.42, "w", 6.6, -3.1, false],
  [-0.3, "w", 7.8, -5.4, false],
  [0.31, "r", 6.2, -1.7, true],
  [0.44, "r", 7.4, -4.6, true],
  [0.62, "r", 5.6, -2.9, true],
] as const;

const Layer = ({ name }: { name: string }) => (
  <picture data-layer className="layer">
    <source media="(max-aspect-ratio: 4/5)" srcSet={`/street/mobile-${name}.webp`} />
    <img src={`/street/desktop-${name}.webp`} alt="" fetchPriority="high" />
  </picture>
);

export function Street() {
  return (
    <div data-street className="absolute">
      <Layer name="back" />
      <div data-layer className="layer lights">
        {LIGHTS.map(([foot, tone, s, delay, away]) => (
          <i
            key={foot}
            className={tone}
            style={{ "--x": `${foot * 100}cqh`, "--a": `${((Math.atan2(0.47, foot) * 180) / Math.PI - 90).toFixed(1)}deg`, animationDuration: `${s}s`, animationDelay: `${delay}s`, animationDirection: away ? "reverse" : "normal" } as React.CSSProperties}
          />
        ))}
      </div>
      <Layer name="ride" />
      <Layer name="wire" />
    </div>
  );
}
