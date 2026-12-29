"use client";
import { useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tick } from "@/lib/random";

const VERT = "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
/** Soft light trails running down the road from the vanishing point; pulses travel along them. */
const TRAILS = /* glsl */ `
varying vec2 v; uniform float aspect; uniform float t;
vec3 trail(vec2 p, float foot, float w, vec3 c, float sp, float ph){
  vec2 a=vec2(0.,-.150), b=vec2(foot,-.62); vec2 d=b-a; float k=clamp(dot(p-a,d)/dot(d,d),0.,1.);
  float dist=length(p-a-d*k), s=w*(.12+k*1.5);
  float run=.45+.55*pow(.5+.5*sin(6.2832*(log(k+.06)*.55-t*sp+ph)),2.);
  return c*exp(-dist*dist/(s*s))*smoothstep(.0,.10,k)*(1.-smoothstep(.55,1.,k))*run; }
void main(){ vec2 p=(v-.5)*vec2(aspect,1.); vec3 c=vec3(0.);
  vec3 W=vec3(1.,.66,.32), R=vec3(1.,.13,.06);
  c+=trail(p,-.62,.011,W,.10,.0)*.50; c+=trail(p,-.52,.008,W,.10,.08)*.42; c+=trail(p,-.30,.009,W,.13,.5)*.26;
  c+=trail(p,.30,.010,R,-.11,.2)*.50; c+=trail(p,.40,.008,R,-.11,.27)*.44; c+=trail(p,.64,.011,R,-.09,.7)*.34;
  gl_FragColor=vec4(c,1.);
}`;
/** Quiet zones: darker behind the key and under the headline. */
const SHADE = /* glsl */ `
varying vec2 v; uniform float aspect; uniform vec2 keyAt; uniform vec2 keySize; uniform float foot;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ vec2 p=(v-.5)*vec2(aspect,1.); vec2 q=(p-keyAt)/keySize;
  float a=.50*exp(-dot(q,q)); a=max(a,foot*smoothstep(-.10,-.50,p.y)); a=max(a,.45*smoothstep(.36,.52,p.y));
  gl_FragColor=vec4(.0022,.0125,.0110,a+(h(gl_FragCoord.xy)-.5)*.008);
  #include <colorspace_fragment>
}`;

const DEPTHS = { far: -9, near: -7, wire: -5, ride: -4 } as const;
export type Visible = { w: number; h: number; camZ: number };

export function StreetNight({ view, portrait, keyY }: { view: Visible; portrait: boolean; keyY: number }) {
  const set = portrait ? "mobile" : "desktop", layers = Object.keys(DEPTHS) as (keyof typeof DEPTHS)[];
  const tex = useTexture(layers.map((l) => `/street/${set}-${l}.webp`));
  const aspect = view.w / view.h, native = portrait ? 390 / 844 : 1.6;
  const mats = useMemo(() => {
    const planes = tex.map((t, i) => {
      const map = t.clone();
      map.colorSpace = THREE.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = THREE.LinearFilter;
      return new THREE.MeshBasicMaterial({ map, transparent: i > 0, depthWrite: false, toneMapped: false });
    });
    const common = { transparent: true, depthWrite: false, toneMapped: false, vertexShader: VERT };
    const trails = new THREE.ShaderMaterial({ ...common, blending: THREE.AdditiveBlending, uniforms: { aspect: { value: aspect }, t: { value: 0 } }, fragmentShader: TRAILS });
    const shade = new THREE.ShaderMaterial({
      ...common,
      uniforms: {
        aspect: { value: aspect },
        keyAt: { value: new THREE.Vector2(0, keyY) },
        keySize: { value: portrait ? new THREE.Vector2(0.17, 0.36) : new THREE.Vector2(0.62, 0.19) },
        foot: { value: portrait ? 0.72 : 0.5 },
      },
      fragmentShader: SHADE,
    });
    return { planes, trails, shade };
  }, [tex, aspect, portrait, keyY]);
  useEffect(
    () => () => {
      mats.planes.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      mats.trails.dispose();
      mats.shade.dispose();
    },
    [mats],
  );
  useFrame(() => {
    tick(mats.trails.uniforms.t);
  });
  /** cover the view at a depth, keeping the artwork's own proportions */
  const size = (z: number, over: number): [number, number] => {
    const f = (view.camZ - z) / view.camZ, h = view.h * f * over, w = view.w * f * over;
    return w / h > native ? [w, w / native] : [h * native, h];
  };
  const full = (z: number): [number, number] => [(view.w * (view.camZ - z)) / view.camZ, (view.h * (view.camZ - z)) / view.camZ];
  return (
    <>
      {layers.map((l, i) => (
        <mesh key={l} position={[0, 0, DEPTHS[l]]} material={mats.planes[i]} renderOrder={i}>
          <planeGeometry args={size(DEPTHS[l], 1.08)} />
        </mesh>
      ))}
      <mesh position={[0, 0, -6]} material={mats.trails} renderOrder={1.5}>
        <planeGeometry args={full(-6)} />
      </mesh>
      <mesh position={[0, 0, -3]} material={mats.shade} renderOrder={9}>
        <planeGeometry args={full(-3)} />
      </mesh>
    </>
  );
}
