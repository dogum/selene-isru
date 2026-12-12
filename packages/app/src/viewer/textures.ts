import { disposeFinishMaps } from "./assets/detail/surfaces";
import { disposeDetailPalette } from "./assets/detail/kit";
import * as THREE from "three";
import { SCENE_COLORS, type SiteMode } from "./bindings";
import { Simplex2 } from "./simplex";

export interface MaterialTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}

export interface ProceduralEnvironment {
  texture: THREE.Texture;
  dispose(): void;
}

type TextureKind = "regolith" | "metal" | "panel";

const textureCache = new Map<TextureKind, MaterialTextureSet>();
let textureAnisotropy = 4;

export function setProceduralTextureAnisotropy(max: number): void {
  textureAnisotropy = Math.max(1, Math.min(8, Math.floor(max)));
  for (const set of textureCache.values()) {
    for (const texture of Object.values(set)) {
      texture.anisotropy = textureAnisotropy;
      texture.needsUpdate = true;
    }
  }
}

export function getMaterialTextures(kind: TextureKind): MaterialTextureSet {
  const cached = textureCache.get(kind);
  if (cached !== undefined) {
    return cached;
  }
  const set =
    kind === "regolith" ? makeRegolithTextures() : kind === "metal" ? makeMetalTextures() : makePanelTextures();
  textureCache.set(kind, set);
  return set;
}

export function disposeProceduralTextures(): void {
  disposeDetailPalette();
  disposeFinishMaps();
  for (const set of textureCache.values()) {
    for (const texture of Object.values(set)) {
      texture.dispose();
    }
  }
  textureCache.clear();
}

export function makeProceduralEnvironment(
  renderer: THREE.WebGLRenderer,
  site: SiteMode
): ProceduralEnvironment {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx !== null) {
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    // Black upper hemisphere, neutral ground return below the horizon. This
    // is a restrained reflection proxy, not an atmospheric blue sky dome.
    sky.addColorStop(0, "#010101");
    sky.addColorStop(0.49, "#020202");
    sky.addColorStop(0.52, site === "equatorial" ? "#66625d" : "#383a3b");
    sky.addColorStop(1, site === "equatorial" ? "#343230" : "#191a1b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const rand = seeded(site === "equatorial" ? 812 : 1217);
    // Give glazing and rounded metal a broken, high-contrast band of
    // reflected terrain. Only the PMREM sees this strip, never the camera.
    let crest = 0;
    const lit = site === "equatorial";
    for (let x = 0; x < canvas.width; x++) {
      const a = 2 * Math.PI * x / canvas.width;
      crest = 0.78 * crest + 2 * (rand() - 0.5);
      const y = 121 + Math.round(3 * Math.sin(8*a) + 2 * Math.sin(17*a) + crest);
      const edge = 0.5 + 0.5 * Math.sin(3*a + 0.35);
      const value = (lit ? 115 : 75) + Math.floor((0.72*edge + 0.28*rand())*95);
      ctx.fillStyle = 'rgb(' + value + ',' + value + ',' + (value + (lit ? -6 : 18)) + ')';
      ctx.fillRect(x, y, 1, 141 - y);
      ctx.fillStyle = lit ? "#756f69" : "#414657";
      ctx.fillRect(x, y + 3 + rand() * 4, 1, 12);
    }
    const fill = ctx.createRadialGradient(96, 146, 5, 96, 146, 82);
    fill.addColorStop(0, "rgba(220,235,255,0.78)");
    fill.addColorStop(0.55, "rgba(102,138,186,0.16)");
    fill.addColorStop(1, "rgba(15,25,45,0)");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 64, 192, 164);
  }

  const source = new THREE.CanvasTexture(canvas);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(source);
  source.dispose();
  pmrem.dispose();
  return {
    texture: target.texture,
    dispose(): void {
      target.dispose();
    }
  };
}

/** Periodic height octaves with small impacts wrapped across tile boundaries.
 * Larger relief, crater profiles and actual contact heights live in geology.ts. */
function makeRegolithTextures(): MaterialTextureSet {
  const size = 384;
  const rand = seeded(1969);
  const height = new Float32Array(size * size).fill(0.5);
  const grain = Float32Array.from(height, () => rand());
  const { lerp, smoothstep, clamp } = THREE.MathUtils;
  for (const [count, strength] of [[9, .28], [25, .22], [66, .18], [154, .14]]) {
    const lattice = Float32Array.from({ length: count * count }, () => rand() - 0.5);
    for (let y = 0; y < size; y++) {
      const v = y * count / size, j = Math.floor(v);
      const a = count * j, b = count * ((j + 1) % count);
      const fy = smoothstep(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = x * count / size, i = Math.floor(u), k = (i + 1) % count;
        const fx = smoothstep(u - i, 0, 1);
        height[y * size + x] += strength * lerp(
          lerp(lattice[a+i], lattice[a+k], fx), lerp(lattice[b+i], lattice[b+k], fx), fy
        );
      }
    }
  }
  for (let n = 0; n < 330; n++) {
    const cx = Math.floor(rand()*size), cy = Math.floor(rand()*size);
    const radius = 1.35 + 8 * rand() ** 5;
    const extent = Math.ceil(radius * 1.45);
    for (let y = -extent; y <= extent; y++) for (let x = -extent; x <= extent; x++) {
      const r = Math.hypot(x, y) / radius;
      const i = ((cy + y + size) % size) * size + (cx + x + size) % size;
      height[i] += 0.09 * Math.exp(-24 * (r-1)**2) - 0.18 * Math.max(0, 1-r*r);
    }
  }
  for (let i = 0; i < height.length; i++) height[i] = clamp(height[i] + (grain[i]-.5)*.115, 0, 1);
  const base = new THREE.Color(SCENE_COLORS.regolith).lerp(new THREE.Color(0x676867), 0.24);
  const dark = new THREE.Color(SCENE_COLORS.regolithDark);
  return makeSet(
    height,
    (h, n) => dark.clone().lerp(base, 0.42 + h * 0.62 + n * 0.18),
    (h, n) => 0.84 + h * 0.13 + n * 0.03,
    (h) => 0.72 + h * 0.22,
    20,
    3.0,
    grain
  );
}

function makeMetalTextures(): MaterialTextureSet {
  const height = makeHeightField(128, 511, 5.25, 4, (x, y) => Math.sin(x * 80) * 0.035 + Math.sin(y * 17) * 0.02);
  return makeSet(
    height,
    (h, n, x) => {
      const line = ((x % 16) / 16) * 0.08;
      return new THREE.Color(0x808895).lerp(new THREE.Color(0x30353d), 0.34 + (1 - h) * 0.26 + n * 0.08 + line);
    },
    (h, n) => 0.42 + (1 - h) * 0.28 + n * 0.08,
    (h) => 0.82 + h * 0.12,
    5,
    2.2
  );
}

function makePanelTextures(): MaterialTextureSet {
  const height = makeHeightField(128, 904, 3.5, 3, (x, y) => {
    const gx = Math.min(x % 0.125, 0.125 - (x % 0.125));
    const gy = Math.min(y % 0.25, 0.25 - (y % 0.25));
    return gx < 0.008 || gy < 0.008 ? 0.18 : 0;
  });
  return makeSet(
    height,
    (h, n, x, y) => {
      const grid = x % 16 === 0 || y % 32 === 0 ? 0.55 : 0;
      return new THREE.Color(0x262b33).lerp(new THREE.Color(SCENE_COLORS.solar), 0.18 + h * 0.12 + grid + n * 0.04);
    },
    (h) => 0.22 + (1 - h) * 0.18,
    (h) => 0.9 + h * 0.08,
    4,
    2.8
  );
}

function makeSet(
  height: Float32Array,
  albedo: (h: number, n: number, x: number, y: number) => THREE.Color,
  roughness: (h: number, n: number, x: number, y: number) => number,
  ao: (h: number, n: number, x: number, y: number) => number,
  repeat: number,
  normalStrength: number,
  noise = makeHeightField(Math.sqrt(height.length), 3001, 24, 2)
): MaterialTextureSet {
  const size = Math.sqrt(height.length);
  const map = imageTexture(size, THREE.SRGBColorSpace, repeat, (data, x, y, i) => {
    const h = height[i];
    const n = noise[i] - 0.5;
    const color = albedo(h, n, x, y).convertLinearToSRGB();
    data[i * 4] = Math.round(color.r * 255);
    data[i * 4 + 1] = Math.round(color.g * 255);
    data[i * 4 + 2] = Math.round(color.b * 255);
    data[i * 4 + 3] = 255;
  });
  const normalMap = imageTexture(size, THREE.NoColorSpace, repeat, (data, x, y, i) => {
    const l = height[y * size + ((x - 1 + size) % size)];
    const r = height[y * size + ((x + 1) % size)];
    const d = height[((y - 1 + size) % size) * size + x];
    const u = height[((y + 1) % size) * size + x];
    // Tangent space: R/U and G/V are slopes, B/Z points out of the surface.
    const normal = new THREE.Vector3((l - r) * normalStrength, (d - u) * normalStrength, 2).normalize();
    data[i * 4] = Math.round((normal.x * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((normal.y * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = Math.round((normal.z * 0.5 + 0.5) * 255);
    data[i * 4 + 3] = 255;
  });
  const roughnessMap = scalarTexture(size, repeat, (x, y, i) => roughness(height[i], noise[i] - 0.5, x, y));
  const aoMap = scalarTexture(size, repeat, (x, y, i) => ao(height[i], noise[i] - 0.5, x, y));
  return { map, normalMap, roughnessMap, aoMap };
}

function imageTexture(
  size: number,
  colorSpace: THREE.ColorSpace,
  repeat: number,
  fill: (data: Uint8ClampedArray, x: number, y: number, i: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx !== null) {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        fill(image.data, x, y, y * size + x);
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return configureTexture(new THREE.CanvasTexture(canvas), colorSpace, repeat);
}

function scalarTexture(size: number, repeat: number, sample: (x: number, y: number, i: number) => number): THREE.CanvasTexture {
  return imageTexture(size, THREE.NoColorSpace, repeat, (data, x, y, i) => {
    const v = Math.round(THREE.MathUtils.clamp(sample(x, y, i), 0, 1) * 255);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
}

function configureTexture(texture: THREE.CanvasTexture, colorSpace: THREE.ColorSpace, repeat: number): THREE.CanvasTexture {
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = textureAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function makeHeightField(
  size: number,
  seed: number,
  scale: number,
  octaves: number,
  detail: (x: number, y: number) => number = () => 0
): Float32Array {
  const simplex = new Simplex2(seed);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const h =
        simplex.fbm(u * scale, v * scale, octaves) * 0.5 +
        simplex.fbm((u + 10.31) * scale * 4, (v - 5.91) * scale * 4, 2) * 0.12 +
        detail(u, v);
      out[y * size + x] = THREE.MathUtils.clamp(0.5 + h, 0, 1);
    }
  }
  return out;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
