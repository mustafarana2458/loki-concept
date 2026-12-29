import { clamp, ramp } from "./story";

/** Everything is synthesised here; no audio files. Starts only from the header button. */
export function createSound() {
  let ctx: AudioContext | null = null, city: GainNode, room: GainNode, master: GainNode, swell: BiquadFilterNode, on = false;

  function noise(c: AudioContext, seconds: number, brown: boolean) {
    const b = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), fade = c.sampleRate * 0.25;
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = brown ? last * 3.2 : w * 0.5;
      }
      for (let i = 0; i < fade; i++) d[i] = d[i] * (i / fade) + d[d.length - Math.floor(fade) + i] * (1 - i / fade); // hides the loop point
    }
    const s = c.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.loopEnd = seconds - 0.25;
    s.start();
    return s;
  }
  const gain = (c: AudioContext, v: number, to: AudioNode) => {
    const g = c.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  };
  const filter = (c: AudioContext, type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  };
  const lfo = (c: AudioContext, hz: number, depth: number, to: AudioParam) => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = hz;
    g.gain.value = depth;
    o.connect(g).connect(to);
    o.start();
  };

  function build() {
    const c = new AudioContext();
    master = gain(c, 0, c.destination);
    city = gain(c, 0, master);
    room = gain(c, 0, master);
    // city: low rumble, tyres passing left and right, one small engine idling far away
    swell = filter(c, "lowpass", 420, 0.3, city);
    noise(c, 7, true).connect(gain(c, 0.55, swell));
    [[0.071, 620, -0.7], [0.113, 900, 0.7]].forEach(([hz, f, side]) => {
      const pan = c.createStereoPanner();
      pan.pan.value = side;
      pan.connect(city);
      lfo(c, hz / 2, 0.6, pan.pan);
      const g = gain(c, 0.05, pan);
      lfo(c, hz, 0.045, g.gain);
      noise(c, 5, false).connect(filter(c, "bandpass", f, 0.6, g));
    });
    const putt = gain(c, 0.028, filter(c, "lowpass", 260, 0.8, city)), engine = c.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 27;
    lfo(c, 0.13, 3, engine.frequency);
    lfo(c, 0.05, 0.018, putt.gain);
    engine.connect(putt);
    engine.start();
    // room: soft air and a barely audible warm hum
    noise(c, 6, true).connect(filter(c, "lowpass", 240, 0.2, gain(c, 0.34, room)));
    [110, 165].forEach((f, i) => {
      const o = c.createOscillator(), g = gain(c, 0.007 / (i + 1), room);
      o.frequency.value = f;
      lfo(c, 0.06 + i * 0.03, 0.003 / (i + 1), g.gain);
      o.connect(g);
      o.start();
    });
    return c;
  }

  return {
    async toggle(next: boolean) {
      on = next;
      if (on) {
        ctx ??= build();
        await ctx.resume();
      }
      if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, on ? 0.35 : 0.08);
    },
    /** Follow the scroll. */
    at(p: number, click: number, outside = 0) {
      if (!ctx || !on) return;
      const t = ctx.currentTime, before = p < click;
      city.gain.setTargetAtTime(before ? 0.5 + 0.5 * ramp(p, 0.02, 0.4) : 0.55 * outside, t, before || outside ? 0.2 : 0.035);
      swell.frequency.setTargetAtTime(420 + 700 * ramp(p, 0.02, 0.4), t, 0.2);
      room.gain.setTargetAtTime(clamp((p - click - 0.04) / 0.2) * (1 - outside), t, 0.35);
    },
    /** Two small metal knocks: the bolt lifts, then lands. */
    click() {
      if (!ctx || !on) return;
      const c = ctx, t0 = c.currentTime + 0.005;
      [[0, 0.35, 1], [0.062, 0.8, 0.72]].forEach(([dt, level, pitch]) => {
        const t = t0 + dt, n = noise(c, 0.6, false), g = gain(c, 0, master);
        g.gain.setValueAtTime(level * 0.7, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.035);
        n.connect(filter(c, "bandpass", 3100 * pitch, 0.9, g));
        n.stop(t + 0.08);
        [[178, 0.09, 0.5], [1870, 0.05, 0.12], [2930, 0.11, 0.07], [4410, 0.07, 0.04]].forEach(([f, decay, a]) => {
          const o = c.createOscillator(), og = gain(c, 0, master);
          o.frequency.value = f * pitch;
          og.gain.setValueAtTime(level * a, t);
          og.gain.exponentialRampToValueAtTime(0.0004, t + decay);
          o.connect(og);
          o.start(t);
          o.stop(t + decay + 0.02);
        });
      });
    },
    hidden(h: boolean) {
      if (ctx && on) void (h ? ctx.suspend() : ctx.resume());
    },
    close() {
      void ctx?.close();
      ctx = null;
    },
  };
}
export type Sound = ReturnType<typeof createSound>;
