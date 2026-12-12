import * as THREE from "three";
import { SCENE_COLORS } from "../bindings";

/**
 * GTAOPass substitutes opaque normals for every mesh and sprite, even a
 * completely transparent billboard. It skips points, so each visual effect
 * uses one soft point batch and writes neither surface depth nor AO.
 */
export class PlantParticles extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private centers: THREE.BufferAttribute;
  private appearance: THREE.BufferAttribute;

  constructor(readonly capacity: number, color: number, additive = false) {
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(color) }, height: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        attribute vec2 appearance;
        uniform float height;
        varying float alpha;
        void main() {
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p;
          gl_PointSize = 0.5 * height * projectionMatrix[1][1] * appearance.x / max(0.01, p.w);
          alpha = appearance.y;
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        varying float alpha;
        void main() {
          float r = 2.0 * length(gl_PointCoord - 0.5);
          float fade = 1.0 - smoothstep(0.0, 1.0, r);
          gl_FragColor = vec4(tint, alpha * fade * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    super(geometry, material);
    const viewport = new THREE.Vector4();
    this.onBeforeRender = renderer => {
      material.uniforms.height.value = renderer.getCurrentViewport(viewport).w;
    };
    this.frustumCulled = false;
    this.visible = false;
    this.centers = new THREE.BufferAttribute(new Float32Array(3 * capacity), 3).setUsage(THREE.DynamicDrawUsage);
    this.appearance = new THREE.BufferAttribute(new Float32Array(2 * capacity), 2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.centers);
    geometry.setAttribute("appearance", this.appearance);
  }

  particle(i: number, x: number, y: number, z: number, diameter: number, alpha: number): void {
    this.centers.setXYZ(i, x, y, z);
    this.appearance.setXY(i, diameter, alpha);
  }

  updateCount(count: number): void {
    this.visible = count > 0;
    this.geometry.setDrawRange(0, count);
    this.centers.needsUpdate = true;
    this.appearance.needsUpdate = true;
  }
}

/** Ballistic ejecta driven by the existing digging and departure events. */
export class DustBurst extends PlantParticles {
  private origin = new THREE.Vector3();
  private velocities: THREE.Vector3[];
  private duration: number;
  private elapsed: number;

  constructor(count: number, private polar: boolean) {
    super(count, polar ? 0x66717d : SCENE_COLORS.regolith);
    this.velocities = Array.from({ length: count }, () => new THREE.Vector3());
    this.duration = this.elapsed = polar ? 1.15 : 1.35;
  }

  emit(at: THREE.Vector3, dir = 0): void {
    this.origin.copy(at);
    this.elapsed = 0;
    this.velocities.forEach((v, i) => {
      const a = this.polar
        ? dir + Math.PI + (i / this.capacity - 0.5) * 1.1
        : (i / this.capacity) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.25;
      const speed = this.polar ? 0.7 + (i % 5) * 0.14 : 1.05 + (i % 7) * 0.18;
      const lift = this.polar ? 0.2 + (i % 4) * 0.1 : 0.24 + (i % 5) * 0.12;
      v.set(Math.cos(a) * speed, lift, Math.sin(a) * speed);
    });
  }

  tick(dt: number): boolean {
    if (this.elapsed >= this.duration) return false;
    this.elapsed += dt;
    const t = this.elapsed;
    const alpha = (this.polar ? 0.22 : 0.28) * Math.max(0, 1 - t / this.duration);
    this.velocities.forEach((v, i) => {
      const size = this.polar ? 0.45 + (i % 4) * 0.1 : 0.55 + (i % 5) * 0.12;
      this.particle(i, this.origin.x + t * v.x, this.origin.y + t * (v.y - 0.81 * t),
        this.origin.z + t * v.z, size, alpha);
    });
    this.updateCount(alpha > 0 ? this.capacity : 0);
    return this.visible;
  }
}

/** The bore and pitch of the tank skids differ between the two authored sites. */
export class CryoVapor extends PlantParticles {
  private rate = 0;
  private tanks = 1;
  private positions: number[];

  constructor(count: number, private polar: boolean) {
    super(count, polar ? 0xc8f3ff : 0xb8e9ff, true);
    this.positions = polar ? [-4.8, -1.6, 1.6, 4.8] : [-4.6, -1.55, 1.55, 4.6];
  }

  setState(count: number, rate: number): void {
    this.tanks = Math.max(1, Math.min(8, count));
    this.rate = THREE.MathUtils.clamp(rate, 0, 1);
  }

  tick(t: number, reduced: boolean): boolean {
    const count = this.rate > 0.015
      ? Math.max(1, Math.round(this.rate * this.capacity * (this.polar ? 0.34 : 0.28))) : 0;
    for (let i = 0; i < count; i++) {
      const tank = i % this.tanks;
      const phase = reduced ? 0.35 : (t * (0.12 + this.rate * 0.2) + i * 0.137) % 1;
      const drift = this.polar ? 0.16 : 0.2;
      const x = this.positions[tank % 4] + Math.sin(i * 2.17) * drift;
      const z = (tank < 4 ? 1 : -1) * (this.polar ? 2.1 : 2.25) + Math.cos(i * 1.71) * drift;
      const y = this.polar ? 4.1 + phase * 2.2 : 4.15 + phase * 2.3;
      const alpha = this.rate * Math.sin(phase * Math.PI) * (this.polar ? 0.11 : 0.085);
      this.particle(i, x, y, z, 0.52 + phase * 0.52, alpha);
    }
    this.updateCount(count);
    return !reduced && this.visible;
  }
}
