// @vitest-environment node
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { expect, it } from "vitest";
import { attachHardware, finishEquipment, inspectionRange } from "../src/viewer/assets/detail";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const series = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, "0"));

// These are independently animated or hidden, so their fittings must never
// be baked into a static ancestor, even when the bind poses look identical.
const controls = {
  "casting-yard": ["Casting_PourPivot"],
  "cryogenic-farm": series("Cryo_Tank_", 8),
  excavator: ["Excavator_BoomPivot", "Excavator_BucketPivot"],
  habitat: series("Habitat_Shield_", 6),
  hauler: ["Hauler_BedPivot"],
  "ilmenite-beneficiation": ["ILM_ScreenDeck", "ILM_SeparatorDrum", "ILM_MillRoot", "ILM_MillShell"],
  "ilmenite-reduction": ["ILM_GaugeNeedle", ...series("ILM_Stack_", 6)],
  "landing-system": ["Landing_Lander", "Landing_RampPivot"],
  "mre-reactor": ["MRE_FeedGate", "MRE_GaugeNeedle", "MRE_TapValve"],
  "polar-cryogenic-farm": series("PolarCryo_Tank_", 8),
  "polar-excavator": ["PolarExcavator_BoomPivot", "PolarExcavator_AugerPivot"],
  "polar-habitat": series("PolarHabitat_Shield_", 6),
  "polar-nuclear-station": ["PolarNuclear_RadiatorRoot"],
  "polar-power-towers": [...series("PolarPower_Tower_", 3), ...series("PolarPower_Tracker_", 3)],
  "power-hub": ["Power_NuclearRoot", "Power_RadiatorRoot",
    ...series("Power_SolarRack_", 12), ...series("Power_SolarTracker_", 12)],
  "receiver-plant": ["Receiver_DishPivot", "Receiver_SabatierRoot", "Receiver_SabatierValvePivot"],
  "sublimation-camp": [...series("Sublimation_Tent_", 3), ...series("Sublimation_ValvePivot_", 3)]
};

function levels(root: THREE.Object3D) {
  const result: THREE.LOD[] = [];
  root.traverse(node => { if (node instanceof THREE.LOD) result.push(node); });
  return result;
}

function inVisibleTree(root: THREE.Object3D, child: THREE.Object3D) {
  let found = false;
  root.traverseVisible(node => { if (node === child) found = true; });
  return found;
}

function checkSwitch(lod: THREE.LOD, range: number) {
  const camera = new THREE.PerspectiveCamera();
  expect(lod.levels).toHaveLength(2);
  const [near, far] = lod.levels;
  expect(far.distance).toBe(range);
  expect(far.object).toBeInstanceOf(THREE.Group);
  expect(far.object.children).toHaveLength(0);
  // At 97% of range we should retain the previous state in both directions.
  const states = [0.5, 0.97, 1.01, 0.97, 0.8].map(fraction => {
    lod.getWorldPosition(camera.position);
    camera.position.z += range * fraction;
    camera.updateMatrixWorld();
    lod.update(camera);
    expect(far.object.visible).toBe(!near.object.visible);
    return near.object.visible;
  });
  expect(states).toEqual([true, true, false, false, true]);
}

for (const [i, [id, required]] of Object.entries(controls).entries()) {
  it(`fits and batches hardware on the compressed ${id} model`, async () => {
    const bytes = readFileSync(new URL(`../src/assets/models/${id}.glb`, import.meta.url));
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
    const finishes = new Set<THREE.MeshStandardMaterial>();
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const material of [node.material].flat()) {
        if (material instanceof THREE.MeshStandardMaterial) finishes.add(material);
      }
    });
    const signals = [...finishes].filter(m => /_(StatusLight|HotMelt|WarmLight)$/.test(m.name));
    const snapshot = () => signals.map(m => [m.name, m.color.getHex(), m.emissive.getHex(), m.emissiveIntensity, m.normalMap]);
    const before = snapshot();
    finishEquipment(scene, 2);
    expect(snapshot()).toEqual(before);
    expect([...finishes].some(m => m.normalMap?.isTexture && m.roughnessMap?.isTexture)).toBe(true);
    const parents = new Map<THREE.Object3D, THREE.Object3D | null>();
    scene.traverse(node => parents.set(node, node.parent));
    attachHardware(scene, 0);
    expect(levels(scene)).toHaveLength(0);
    scene.traverse(node => { if (!parents.has(node)) throw new Error(`Low added ${node.name}`); });

    // Allow up to 30 cm of new projections, including handrails and antennas.
    const envelope = new THREE.Box3().setFromObject(scene, true).expandByScalar(0.3);
    const quality = ([1, 2, 3] as const)[i % 3];
    attachHardware(scene, quality);
    scene.updateMatrixWorld(true);
    expect([...parents].every(([node, parent]) => node.parent === parent)).toBe(true);
    const lods = levels(scene);
    let newMeshes = 0;
    scene.traverse(node => { if (!parents.has(node) && node instanceof THREE.Mesh) newMeshes++; });
    expect(newMeshes).toBe(lods.length);
    const mounts = lods.map(lod => lod.parent!.name);
    expect(mounts).toEqual(expect.arrayContaining(required));
    expect(new Set(mounts).size).toBe(lods.length);
    expect(lods.length).toBeLessThanOrEqual(required.length + 2);

    // Mirror CustomAssetModel's template cloning. Only geometry is checked
    // for sharing here, before the application clones the instance materials.
    const instance = clone(scene);
    const copies = levels(instance);
    expect(copies).toHaveLength(lods.length);
    let triangles = 0, bufferBytes = 0;
    for (const [j, lod] of lods.entries()) {
      expect(parents.has(lod.parent!)).toBe(true);
      const mesh = lod.levels[0].object as THREE.Mesh;
      expect(mesh.isMesh).toBe(true);
      expect(envelope.containsBox(new THREE.Box3().setFromObject(mesh, true))).toBe(true);
      const { attributes, index } = mesh.geometry;
      expect(attributes.position.count).toBeGreaterThan(0);
      for (const attr of Object.values(attributes)) {
        expect(attr.count).toBe(attributes.position.count);
        expect(attr.array.every(Number.isFinite)).toBe(true);
        bufferBytes += attr.array.byteLength;
      }
      expect(index!.array.every(n => n < attributes.position.count)).toBe(true);
      expect(index!.count % 3).toBe(0);
      triangles += index!.count / 3;
      bufferBytes += index!.array.byteLength;

      const copy = copies[j];
      const fitting = copy.levels[0].object as THREE.Mesh;
      expect(copy.parent!.name).toBe(lod.parent!.name);
      expect(fitting.geometry).toBe(mesh.geometry);
      checkSwitch(copy, inspectionRange[quality]);
      expect(inVisibleTree(instance, fitting)).toBe(true);
      copy.parent!.visible = false;
      expect(inVisibleTree(instance, fitting)).toBe(false);
      expect(inVisibleTree(scene, mesh)).toBe(true);
      copy.parent!.visible = true;
    }
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(20_000);
    expect(bufferBytes).toBeLessThanOrEqual(2 * 1024 * 1024);
  });
}
