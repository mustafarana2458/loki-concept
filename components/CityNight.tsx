"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** Lahore traffic at night, fully out of focus: soft discs in two streams plus a dim skyline glow. No signs, no plates. */
const VERT = /* glsl */ `
attribute vec4 disc; attribute vec4 tint; varying vec2 v; varying vec4 c; varying float soft;
void main(){ v=position.xy*2.; c=tint; soft=disc.w;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vec3(disc.xy+position.xy*disc.z*vec2(1.,1.),0.),1.); }`;
const FRAG = /* glsl */ `
varying vec2 v; varying vec4 c; varying float soft;
void main(){ float r=length(v); float d=1.-smoothstep(1.-soft,1.,r); d*=.72+.28*smoothstep(.35,.95,r); gl_FragColor=vec4(c.rgb,max(c.a*d+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012*step(.001,d),0.));
  #include <colorspace_fragment>
}`;
const BACK = /* glsl */ `
varying vec2 v; uniform float aspect;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ vec2 p=(v-.5)*vec2(aspect,1.);
  vec3 c=mix(vec3(.0012,.0095,.0088),vec3(.0022,.0165,.0150),smoothstep(-.6,.5,p.y));
  c+=vec3(.060,.024,.006)*exp(-pow((p.y+.21)*7.5,2.))*(.55+.45*exp(-p.x*p.x*1.6));
  c+=vec3(.012,.0055,.002)*exp(-pow((p.y+.42)*3.,2.));
  c*=1.-.35*smoothstep(.35,1.15,length(p));
  c+=(h(gl_FragCoord.xy)-.5)*.0012;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export function CityNight({ width, height }: { width: number; height: number }) {
  const { back, lights, geo } = useMemo(() => {
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const disc: number[] = [], tint: number[] = [];
    const push = (x: number, y: number, r: number, soft: number, col: string, a: number) => {
      const c = new THREE.Color(col);
      disc.push(x * width * spread, y * height, r * height, soft);
      tint.push(c.r, c.g, c.b, a * dim);
    };
    // narrow screens: open the two streams up so they never pile behind the key
    const portrait = width < height, spread = portrait ? 1.7 : 1, dim = portrait ? 0.7 : 1;
    const horizon = -0.2;
    // distant street lamps, packed low along the horizon
    for (let i = 0; i < 40; i++) push(rnd() - 0.5, horizon + 0.005 + Math.pow(rnd(), 3) * 0.1, 0.03 + rnd() * 0.05, 0.6, rnd() > 0.2 ? "#ffa84f" : "#8fc4ad", 0.03 + rnd() * 0.07);
    // headlights to the left, tail lights to the right, in pairs, growing towards the viewer
    for (let i = 0; i < 26; i++) {
      const t = Math.pow(rnd(), 1.5), left = i % 2 === 0;
      const x = (left ? -1 : 1) * ((portrait ? 0.11 : 0.05) + t * 0.52) + (rnd() - 0.5) * 0.08, y = horizon - 0.015 - t * 0.2, r = 0.035 + t * 0.17;
      const col = left ? (rnd() > 0.4 ? "#ffd79c" : "#ffb055") : rnd() > 0.35 ? "#e23a1c" : "#ff7a2a";
      const a = 0.2 - t * 0.12, gap = r * 0.95 * (height / width);
      push(x - gap, y, r, 0.12 + t * 0.4, col, a);
      push(x + gap, y, r, 0.12 + t * 0.4, col, a);
      push(x, y - r * 1.5 - 0.03, r * 2.4, 0.95, col, a * 0.22); // wet-road smear
    }
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    g.index = plane.index;
    g.setAttribute("position", plane.attributes.position);
    g.setAttribute("disc", new THREE.InstancedBufferAttribute(new Float32Array(disc), 4));
    g.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(tint), 4));
    g.instanceCount = disc.length / 4;
    return {
      geo: g,
      back: new THREE.ShaderMaterial({
        depthWrite: false,
        uniforms: { aspect: { value: width / height } },
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: BACK,
      }),
      lights: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT, fragmentShader: FRAG }),
    };
  }, [width, height]);
  useEffect(() => () => [back, lights, geo].forEach((d) => d.dispose()), [back, lights, geo]);
  return (
    <group position={[0, 0, -9]}>
      <mesh material={back} renderOrder={-3}>
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh geometry={geo} material={lights} frustumCulled={false} renderOrder={-2} />
    </group>
  );
}
