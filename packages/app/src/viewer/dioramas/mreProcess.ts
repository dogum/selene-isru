import type { SimParams, SimResult } from "@selene-isru/engine";
import * as THREE from "three";
import { EquatorialEquipmentAsset } from "../assets/EquatorialEquipmentAsset";
import { MreReactorAsset } from "../assets/MreReactorAsset";
import { brickCount, gridGlowIntensity, METAL_BILLET_CAP, metalBilletCount, SCENE_COLORS } from "../bindings";
import { enableBloom } from "../layers";
import type { TweenManager } from "../tween";
import { BilletStack } from "./earthworks";
import { flatMat, makeContactShadow, materialMaps, roundedBox } from "./shared";
import type { ProcessSite, SoilProcess } from "./soilProcess";

const SLAG_DROP_CAP = 18;

/** Molten regolith electrolysis: the reactor, its slag line, and the yard that casts what comes out. */
export class MreProcess implements SoilProcess {
  readonly group = new THREE.Group();
  readonly assets: Record<string, THREE.Object3D> = {};
  readonly gridTap: [number, number];

  private reactor: MreReactorAsset;
  private castingAsset: EquatorialEquipmentAsset;
  private heatRibbonMat: THREE.ShaderMaterial;
  private bricks: THREE.InstancedMesh;
  private slagDrops: THREE.InstancedMesh;
  private billets: BilletStack;
  private hotLine = new THREE.Group();
  private slagStart = new THREE.Vector3();
  private slagEnd = new THREE.Vector3();
  private readonly brickCap: number;

  constructor({ reactor, yard, hardware, quality, sampleHeight, onReady }: ProcessSite) {
    this.brickCap = quality.brickCap;
    this.gridTap = [reactor.x + 4.1, -2];
    hardware.plinth(yard, 9.4, 6.8);

    /* the reactor: reproducible Blender asset with grounded service area. */
    this.reactor = new MreReactorAsset(onReady, quality.detailLevel);
    this.reactor.group.position.set(reactor.x, reactor.y + 0.015, reactor.z);
    this.group.add(this.reactor.group);
    this.assets.reactor = this.reactor.group;
    const reactorShadow = makeContactShadow(5.15, 4.8, 0.3);
    reactorShadow.position.set(reactor.x, reactor.y + 0.025, reactor.z);
    this.group.add(reactorShadow);

    // Transfer from MRE_SlagTap onto the inclined refractory conveyor.
    this.slagStart.set(reactor.x + 3.18, reactor.y + 0.73, reactor.z + 1.65);
    this.slagEnd.set(yard.x - 2.65, yard.y + 2.34, yard.z + 0.45);
    const channelLen = this.slagStart.distanceTo(this.slagEnd);
    const channel = new THREE.Mesh(
      roundedBox(channelLen, 0.16, 0.7, 0.045, 1),
      flatMat(SCENE_COLORS.meltDeep, { emissive: SCENE_COLORS.meltDeep, emissiveIntensity: 1.1 })
    );
    channel.position.lerpVectors(this.slagStart, this.slagEnd, 0.5);
    channel.quaternion.copy(hardware.conveyor(this.slagStart, this.slagEnd));
    enableBloom(channel);
    this.hotLine.add(channel);
    this.group.add(this.hotLine);

    this.heatRibbonMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.2 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin((uv.x * 8.0 + uTime * 1.7)) * 0.035 * sin(uv.y * 3.14159);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float band = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.38, 1.0, vUv.y));
          float thread = 0.55 + 0.45 * sin(vUv.x * 42.0 + vUv.y * 8.0);
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.13) * thread, uOpacity * band * 0.32);
        }
      `
    });
    const heatRibbon = new THREE.Mesh(new THREE.PlaneGeometry(channelLen, 1.2, 48, 2), this.heatRibbonMat);
    heatRibbon.position.copy(channel.position);
    heatRibbon.position.y += 0.5;
    heatRibbon.quaternion.copy(channel.quaternion);
    this.hotLine.add(heatRibbon);

    this.slagDrops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.18, 8, 6),
      flatMat(SCENE_COLORS.meltDeep, {
        emissive: SCENE_COLORS.meltDeep,
        emissiveIntensity: 1.3,
        roughness: 0.35
      }),
      SLAG_DROP_CAP
    );
    this.slagDrops.count = SLAG_DROP_CAP;
    enableBloom(this.slagDrops);
    this.hotLine.add(this.slagDrops);
    this.updateSlagStream(0);

    /* the casting yard: generated process machinery plus instanced output. */
    this.castingAsset = new EquatorialEquipmentAsset("castingYard", onReady, quality.detailLevel);
    this.castingAsset.group.position.set(yard.x, yard.y + 0.015, yard.z);
    this.group.add(this.castingAsset.group);
    this.assets.castingYard = this.castingAsset.group;
    const brickGeo = roundedBox(1.1, 0.45, 0.55, 0.055, 1);
    const grit = materialMaps("regolith");
    const brickMat = flatMat(0xffffff, {
      normalMap: grit.normalMap, roughnessMap: grit.roughnessMap,
      roughness: 0.88,
      metalness: 0,
      normalScale: 0.42,
      envMapIntensity: 0.1
    });
    this.bricks = new THREE.InstancedMesh(brickGeo, brickMat, quality.brickCap);
    this.bricks.castShadow = true;
    const m = new THREE.Matrix4();
    const decks = hardware.coolingRacks(yard);
    const hot = new THREE.Color(SCENE_COLORS.meltDeep);
    const cold = new THREE.Color(0x686360);
    const c = new THREE.Color();
    for (let i = 0; i < quality.brickCap; i++) {
      // A complete layer on each rack holds two columns by six rows.
      const deck = decks[Math.floor(i / 12) % decks.length];
      const layer = Math.floor(i / (12 * decks.length));
      m.makeTranslation(
        deck.x + (i % 2 ? 0.56 : -0.56),
        deck.y + 0.225 + layer * 0.45,
        deck.z + (Math.floor(i / 2) % 6 - 2.5) * 0.575
      );
      this.bricks.setMatrixAt(i, m);
      this.bricks.setColorAt(i, c.copy(hot).lerp(cold, Math.min(1, i / 10)));
    }
    this.bricks.receiveShadow = true;
    this.bricks.computeBoundingSphere();
    this.bricks.count = 0;
    this.bricks.instanceMatrix.needsUpdate = true;
    if (this.bricks.instanceColor !== null) {
      this.bricks.instanceColor.needsUpdate = true;
    }
    this.group.add(this.bricks);
    this.billets = new BilletStack(METAL_BILLET_CAP, quality.detailLevel, yard.x - 3, yard.z + 5, sampleHeight);
    this.group.add(this.billets.group);
    const yardShadow = makeContactShadow(8, 5.5, 0.28);
    yardShadow.position.set(yard.x, yard.y + 0.025, yard.z + 1.2);
    this.group.add(yardShadow);
  }

  feeders(): THREE.Mesh[] {
    return [];
  }

  apply(result: SimResult, params: SimParams, tweens: TweenManager, ms: number): void {
    this.applyLoad(result, params, gridGlowIntensity(result.energy.gridPowerW));
    this.hotLine.visible = result.construction.slagPerYearT > 0;
    tweens.add("eq.bricks", this.bricks.count, brickCount(result.construction.slagPerYearT, this.brickCap), ms, (v) => {
      this.bricks.count = Math.round(v);
    });
    this.billets.setCount(metalBilletCount(result));
  }

  applyLoad(result: SimResult, params: SimParams, glow: number): void {
    this.reactor.apply(result, params, glow);
  }

  glow(glow: number): void {
    for (const material of this.castingAsset.materials("CAST_WarmLight")) {
      material.emissiveIntensity = 1.4 + glow * 0.8;
    }
  }

  tick(t: number, reduced: boolean): void {
    this.reactor.tick(t, reduced);
    if (reduced) {
      this.heatRibbonMat.uniforms.uOpacity.value = 0.12;
      return;
    }
    const pour = this.castingAsset.node("Casting_PourPivot");
    if (pour !== null) {
      pour.rotation.z = Math.sin(t * 0.65) * 0.16;
    }
    this.heatRibbonMat.uniforms.uTime.value = t;
    this.heatRibbonMat.uniforms.uOpacity.value = 0.16 + 0.07 * Math.sin(t * 1.9) ** 2;
    this.updateSlagStream(t);
    this.updateBrickCooling(t);
  }

  dispose(): void {
    this.reactor.dispose();
    this.castingAsset.dispose();
    this.bricks.dispose();
    this.billets.dispose();
    this.slagDrops.dispose();
  }

  private updateSlagStream(t: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < SLAG_DROP_CAP; i++) {
      const u = ((t * 0.18 + i / SLAG_DROP_CAP) % 1 + 1) % 1;
      p.lerpVectors(this.slagStart, this.slagEnd, u);
      p.y += 0.085 + Math.sin(t * 3 + i) * 0.018;
      q.setFromEuler(new THREE.Euler(t * 0.7 + i, u * Math.PI * 2, Math.sin(t + i) * 0.35));
      const scale = 0.58 + Math.sin(u * Math.PI) * 0.62;
      s.set(scale * (1 + 0.18 * Math.sin(t * 2 + i)), scale * 0.76, scale * 0.82);
      m.compose(p, q, s);
      this.slagDrops.setMatrixAt(i, m);
    }
    this.slagDrops.instanceMatrix.needsUpdate = true;
  }

  private updateBrickCooling(t: number): void {
    const count = this.bricks.count;
    if (count <= 0 || this.bricks.instanceColor === null) {
      return;
    }
    const hot = new THREE.Color(SCENE_COLORS.meltDeep);
    const cold = new THREE.Color(0x686360);
    const c = new THREE.Color();
    const lead = Math.floor(t * 1.6) % count;
    for (let i = 0; i < count; i++) {
      const age = (lead - i + count) % count;
      const heat = Math.max(0, 1 - age / 10);
      c.copy(cold).lerp(hot, heat);
      this.bricks.setColorAt(i, c);
    }
    this.bricks.instanceColor.needsUpdate = true;
  }
}
