import * as THREE from "three";

type Surface = "foil" | "machined" | "cells";
const maps = new Map<Surface, { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture }>();

export function disposeFinishMaps(): void {
  for (const { normalMap, roughnessMap } of maps.values()) {
    normalMap.dispose();
    roughnessMap.dispose();
  }
  maps.clear();
}

function texture(data: Uint8Array<ArrayBuffer>, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipMapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Reuse the generated mesh UVs. Modulate microsurface response only, leaving
 * simulator-driven base colours and status emissions completely independent. */
export function finishMaps(kind: Surface) {
  const cached = maps.get(kind);
  if (cached) return cached;
  const n = 128;
  const height = new Float32Array(n*n);
  const normal = new Uint8Array(n*n*4).fill(255);
  const rough = new Uint8Array(n*n*4).fill(255);
  let seed = 732;
  function rand(): number {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  }
  for (let y = 0; y < n; y++) {
    const stroke = rand();
    for (let x = 0; x < n; x++) {
      const i = y*n+x, grain = rand();
      if (kind === "foil") {
        const p = Math.sin((x+y) * Math.PI/16) * Math.sin((x-y) * Math.PI/16);
        const fold = Math.min(1, Math.abs(p)*3);
        height[i] = 0.4*fold + 0.15*grain + 0.08*Math.sin((3*x+y)*Math.PI/8);
        rough[i*4+1] = 210 + 31 * grain + 13 * fold;
      } else if (kind === "machined") {
        height[i] = 0.13*stroke + 0.04*grain;
        rough[i*4+1] = 199 + 41*stroke + 14*grain;
      } else {
        const bus = x%16 === 0 || y%32 === 0;
        height[i] = bus ? 0.34 : 0;
        rough[i*4+1] = bus ? 255 : 156 + 15*grain;
      }
    }
  }
  const v = new THREE.Vector3();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = (u: number, w: number) => height[((w+n)%n)*n + (u+n)%n];
    v.set(h(x-1,y) - h(x+1,y), h(x,y-1) - h(x,y+1), 2).normalize();
    const i = (y*n+x)*4;
    normal[i] = Math.round(127.5*(v.x+1));
    normal[i+1] = Math.round(127.5*(v.y+1));
    normal[i+2] = Math.round(127.5*(v.z+1));
  }
  const result = { normalMap: texture(normal, n), roughnessMap: texture(rough, n) };
  maps.set(kind, result);
  return result;
}
