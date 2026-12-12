import * as THREE from "three";
import { flatMat, makePowerLine, materialMaps } from "./shared";

type HeightSampler = (x: number, z: number) => number;
type RoutePoint = [x: number, z: number];

const FRAME = 0x3e4853;
const ALLOY = 0xb0b7bf;
const THERMAL = 0xe1ded1;
const OCHRE = 0xd58835;
const up = new THREE.Vector3(0, 1, 0);

/** X along a run, Y normal to the run, no roll about X. */
function alignment(tangent: THREE.Vector3): THREE.Quaternion {
  const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
  const normal = new THREE.Vector3().crossVectors(side, tangent);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, normal, side));
}

/**
 * Static fittings share a single box batch per site. Dimensions are visual
 * proxies for the diorama, independent of the engineering model's sizing.
 */
export class PlantHardware {
  private parts: THREE.Matrix4[] = [];
  private colors: number[] = [];

  constructor(private sample: HeightSampler, private detail: number) {}

  private box(p: THREE.Vector3, w: number, h: number, d: number, color: number, q = new THREE.Quaternion()): void {
    this.parts.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, h, d)));
    this.colors.push(color);
  }

  private foot(p: THREE.Vector3, size: number, q: THREE.Quaternion): void {
    const floor = this.sample(p.x, p.z);
    if (floor > p.y) return;
    this.box(p.clone().setY(floor), size * 1.9, 0.12, size * 1.9, ALLOY, q);
    this.box(p.clone().setY((p.y + floor) * 0.5), size, p.y - floor, size, FRAME, q);
  }

  /** Continue the slab into the graded shoulder wherever the terrain drops
   * below a corner. The top of the skirt is recessed behind the bevel. */
  plinth(center: THREE.Vector3, width: number, depth: number): void {
    const { x, z } = center;
    const top = this.sample(x, z) + 0.12;
    let low = top;
    for (let i = 0; i <= 32; i++) {
      const u = i / 32 - 0.5;
      for (const v of [-0.5, 0.5]) {
        low = Math.min(low, this.sample(x + u * width, z + v * depth),
          this.sample(x + v * width, z + u * depth));
      }
    }
    low -= 0.25;
    this.box(new THREE.Vector3(x, (top + low) / 2, z), width - 0.23, top - low, depth - 0.23, 0x49484a);
  }

  /** A raised tray under the existing power-flow trace, with saddles and terminations. */
  feeder(route: RoutePoint[], color: number): THREE.Mesh {
    const path = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const n = Math.ceil(path.getLength() / (this.detail === 0 ? 1.65 : 1.1));
    const points = path.getSpacedPoints(n);
    for (const p of points) p.y = this.sample(p.x, p.z) + 0.32;
    for (let i = 1; i <= n; i++) {
      const a = points[i - 1];
      const b = points[i];
      const length = a.distanceTo(b);
      const center = a.clone().lerp(b, 0.5);
      const tangent = b.clone().sub(a).normalize();
      const q = alignment(tangent);
      const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
      this.box(center.clone().setY(center.y - 0.1), length + 0.02, 0.12, 0.36, FRAME, q);
      if (this.detail > 0) {
        for (const sign of [-1, 1]) {
          const rail = center.clone().addScaledVector(side, sign * 0.144);
          this.box(rail, length, 0.1, 0.061, ALLOY, q);
        }
      }
      const yaw = new THREE.Quaternion().setFromAxisAngle(up, -Math.atan2(tangent.z, tangent.x));
      if (i % 2 === 0 || i === n) {
        this.box(a.clone().setY(a.y - 0.13), 0.18, 0.16, 0.5, ALLOY, yaw);
        this.foot(a.clone().setY(a.y - 0.16), 0.16, yaw);
        if (this.detail > 1) this.box(a, 0.085, 0.15, 0.4, THERMAL, yaw);
      }
      for (const p of [i === 1 ? a : null, i === n ? b : null]) {
        if (!p) continue;
        this.box(p.clone().setY(p.y - 0.08), 0.5, 0.5, 0.68, FRAME, yaw);
        this.box(p.clone().setY(p.y + 0.18), 0.52, 0.08, 0.71, THERMAL, yaw);
        this.box(p.clone().setY(p.y + 0.23), 0.12, 0.022, 0.59, color, yaw);
      }
    }
    return makePowerLine(points.map((p) => p.clone().setY(p.y + 0.055)), color);
  }

  /** Inclined transfer line between the authored slag tap and casting hopper. */
  conveyor(start: THREE.Vector3, end: THREE.Vector3): THREE.Quaternion {
    const tangent = end.clone().sub(start).normalize();
    const length = start.distanceTo(end);
    const q = alignment(tangent);
    const yaw = new THREE.Quaternion().setFromAxisAngle(up, -Math.atan2(tangent.z, tangent.x));
    const local = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(start);
    this.box(local(length / 2, -0.17, 0), length, 0.21, 0.93, FRAME, q);
    const bays = Math.ceil(length / 2.6);
    for (const sign of [-1, 1]) {
      this.box(local(length / 2, 0.03, sign * 0.415), length, 0.31, 0.145, ALLOY, q);
      this.box(local(length / 2, 0.19, sign * 0.415), length, 0.05, 0.17, THERMAL, q);
    }
    for (let i = 1; i < bays; i++) {
      const x = (length * i) / bays;
      this.box(local(x, -0.28, 0), 0.23, 0.14, 1.18, ALLOY, q);
      for (const sign of [-1, 1]) {
        this.foot(local(x, -0.28, sign * 0.43), 0.17, yaw);
        this.box(local(x, -0.036, sign * 0.49), 0.18, 0.44, 0.08, OCHRE, q);
        if (this.detail > 0) {
          this.box(local(x, 0.095, sign * 0.54), 0.09, 0.09, 0.04, FRAME, q);
        }
      }
    }
    for (const sign of [-1, 1]) {
      this.box(local(length - 0.35, -0.03, sign * 0.61), 0.75, 0.51, 0.35, FRAME, q);
      this.box(local(length - 0.35, -0.03, sign * 0.8), 0.53, 0.34, 0.05, OCHRE, q);
    }
    return q;
  }

  /** Six independently levelled cooling racks downstream of the GLB conveyor. */
  coolingRacks(origin: THREE.Vector3): THREE.Vector3[] {
    const decks: THREE.Vector3[] = [];
    const q = new THREE.Quaternion();
    for (let i = 0; i < 6; i++) {
      const x = origin.x + 6.1 + (i % 3) * 2.65;
      const z = origin.z + (i < 3 ? -2.05 : 2.05);
      const corners = [-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => new THREE.Vector3(x + sx * 1.01, 0, z + sz * 1.55))
      );
      const deck = Math.max(this.sample(x, z), ...corners.map((p) => this.sample(p.x, p.z))) + 0.33;
      decks.push(new THREE.Vector3(x, deck, z));
      for (const p of corners) this.foot(p.setY(deck - 0.12), 0.21, q);
      this.box(new THREE.Vector3(x, deck - 0.087, z), 2.37, 0.174, 3.59, FRAME);
      for (const sign of [-1, 1]) {
        this.box(new THREE.Vector3(x + sign * 1.16, deck, z), 0.064, 0.15, 3.59, ALLOY);
        if (this.detail > 0) {
          for (const sx of [-1, 1]) {
            this.box(new THREE.Vector3(x + sx * 0.94, deck - 0.08, z + sign * 1.8), 0.32, 0.14, 0.03, OCHRE);
          }
        }
      }
    }
    return decks;
  }

  /** Rigid mission pennants, ordered so the simulator can expose a prefix. */
  missionMarkers(origin: THREE.Vector3, count: number): THREE.InstancedMesh {
    const frames = new PlantHardware(this.sample, this.detail);
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const x = origin.x + 9.4 * Math.cos(a);
      const z = origin.z + 9.4 * Math.sin(a);
      const anchor = new THREE.Vector3(x, this.sample(x, z), z);
      const q = new THREE.Quaternion().setFromAxisAngle(up, -a - Math.PI / 2);
      const at = (u: number, h: number) => new THREE.Vector3(u, h, 0).applyQuaternion(q).add(anchor);
      frames.box(at(0, 0.02), 0.33, 0.18, 0.33, FRAME, q);
      frames.box(at(0, 0.83), 0.065, 1.61, 0.065, ALLOY, q);
      frames.box(at(0.34, 1.57), 0.78, 0.042, 0.06, FRAME, q);
      frames.box(at(0.37, 1.35), 0.69, 0.42, 0.026, 0xff7519, q);
      frames.box(at(0.15, 1.35), 0.07, 0.42, 0.033, THERMAL, q);
    }
    const batch = frames.mesh();
    batch.name = "Landing mission markers";
    batch.computeBoundingSphere();
    batch.count = 0;
    return batch;
  }

  mesh(): THREE.InstancedMesh {
    const batch = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      flatMat(0xffffff, { roughness: 0.56, metalness: 0.33 }),
      this.parts.length
    );
    batch.name = "Service trays, terminal boxes and support frames";
    batch.castShadow = this.detail > 0;
    batch.receiveShadow = true;
    this.parts.forEach((matrix, index) => {
      batch.setMatrixAt(index, matrix);
      batch.setColorAt(index, new THREE.Color(this.colors[index]));
    });
    return batch;
  }
}

/** Bed-local heap. Shared edge samples keep the crown welded to its sides. */
export function haulLoad(detail: number): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(2.38, 1, 1.6, 10 + detail * 4, 1, 7 + detail * 3);
  const p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 1.19;
    const z = p.getZ(i) / 0.8;
    const grain = Math.sin(x * 51 + z * 31) * Math.cos(x * 17 - z * 43);
    const crown = Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z);
    p.setY(i, p.getY(i) > 0 ? 0.51 + 0.45 * crown + 0.08 * grain : 0);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, flatMat(0xe9dbca, {
    ...materialMaps("regolith"), roughness: 1, normalScale: 0.68, envMapIntensity: 0.12
  }));
  mesh.position.y = -0.13;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

/** Bevelled annular sectors follow the 5.4 m central apron; one draw for the entire ring. */
export function landingSector(count: number): THREE.BufferGeometry {
  const xyz: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const segments = 6;
  const half = Math.PI / count - 0.004;
  // Cross-section walks from the apron seam outwards, including a recessed
  // expansion joint and a flush high-contrast approach mark.
  const profile = [
    [5.47, -0.1, FRAME], [5.47, 0.18, 0x70747a], [5.55, 0.26, 0x807c76],
    [7.02, 0.26, 0x4a4946], [7.055, 0.22, 0x4a4946], [7.09, 0.26, 0x89857e],
    [8.03, 0.26, THERMAL], [8.19, 0.26, 0x75736f], [8.49, 0.26, 0xa39c90],
    [8.57, 0.18, FRAME], [8.57, -0.1, FRAME]
  ];
  for (let i = 0; i < profile.length - 1; i++) {
    const [radius, y, color] = profile[i];
    for (let j = 0; j < segments; j++) {
      const c = new THREE.Color(color === THERMAL && (j === 2 || j === 3) ? OCHRE : color);
      const offset = xyz.length / 3;
      for (const [r, h] of [[radius, y], profile[i + 1]]) {
        for (const step of [j, j + 1]) {
          const angle = (step * 2 / segments - 1) * half;
          xyz.push(r * Math.cos(angle), h, r * Math.sin(angle));
          uv.push((r - 5.47) / 3.1, step / segments);
          colors.push(c.r, c.g, c.b);
        }
      }
      index.push(offset, offset + 1, offset + 2, offset + 2, offset + 1, offset + 3);
    }
  }
  // Close both radial ends, also exposed when only part of the apron is built.
  for (const sign of [-1, 1]) {
    const offset = xyz.length / 3;
    for (let i = 1; i < profile.length - 1; i++) {
      const [r, top] = profile[i];
      for (const h of [-0.1, top]) {
        xyz.push(r * Math.cos(half), h, sign * r * Math.sin(half));
        uv.push((r - 5.47) / 3.1, h);
        colors.push(0.075, 0.076, 0.077);
      }
      if (i === 1) continue;
      const j = offset + (i - 2) * 2;
      if (sign < 0) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      else index.push(j, j + 2, j + 1, j + 2, j + 3, j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Fit the chassis to the mean support plane under its outer wheel / track contacts. */
export function placeChassis(
  root: THREE.Object3D, sample: HeightSampler, x: number, z: number, yaw: number,
  halfBase: number, halfTrack: number, axleOffset: number
): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let sum = 0;
  let fore = 0;
  let across = 0;
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      const h = sample(x + i * halfBase * c + j * halfTrack * s, z - i * halfBase * s + j * halfTrack * c);
      sum += h;
      fore += h * i;
      across += h * j;
    }
  }
  root.position.set(x, sum / 4 + axleOffset, z);
  root.rotation.set(-Math.atan(across / (4 * halfTrack)), yaw, Math.atan(fore / (4 * halfBase)), "YZX");
}
