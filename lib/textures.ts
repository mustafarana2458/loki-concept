import * as THREE from "three";

/** Brightest value the reflection maps can hold. */
export const ENV_RANGE = 12;
const cache = new Map<string, Promise<ImageBitmap>>();
/** Decoded off the main thread, once per page. */
export function bitmap(url: string, flip: boolean) {
  const id = `${url}/${flip}`;
  let p = cache.get(id);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${url} ${r.status}`))))
      .then((b) => createImageBitmap(b, { imageOrientation: flip ? "flipY" : "none", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
    cache.set(id, p);
    p.catch(() => cache.delete(id));
  }
  return p;
}
export function colorTexture(image: ImageBitmap) {
  const t = new THREE.Texture(image);
  t.flipY = false; // already turned while decoding
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A reflection map baked by scripts/bake_env.mjs, back in the half-float layout three.js samples. */
export async function envTexture(name: "studio" | "room") {
  const b = await bitmap(`/env/${name}.webp`, false), c = document.createElement("canvas");
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  const px = g.getImageData(0, 0, b.width, b.height).data, table = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat((i / 255) ** 2 * ENV_RANGE)), one = THREE.DataUtils.toHalfFloat(1);
  const half = new Uint16Array(px.length);
  for (let i = 0; i < px.length; i++) half[i] = i % 4 === 3 ? one : table[px[i]];
  const t = new THREE.DataTexture(half, b.width, b.height, THREE.RGBAFormat, THREE.HalfFloatType, undefined, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter);
  t.mapping = THREE.CubeUVReflectionMapping as THREE.AnyMapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
