import * as THREE from "three";
import type { QualityProfile } from "../../bindings";
import { finishMaps } from "./surfaces";
import { DetailKit } from "./kit";
import { ilmenitePlant } from "./ilmenite";
import { mobility } from "./mobility";
import { outpost } from "./outpost";
import { power } from "./power";
import { processHardware } from "./process";

export type DetailLevel = QualityProfile["detailLevel"];
export const inspectionRange = [0, 40, 56, 85] as const;

// Use authored root names, independent of Vite URL fingerprints, scenario
// labels and translated catalog names. Checked against every distributed GLB.
const models: Record<string, [string, (kit: DetailKit, id: string) => void]> = {
  Excavator: ["excavator", mobility],
  Hauler: ["hauler", mobility],
  PolarExcavator: ["polar-excavator", mobility],
  CastingYard: ["casting-yard", processHardware],
  MRE_Reactor: ["mre-reactor", processHardware],
  IlmeniteBeneficiation: ["ilmenite-beneficiation", ilmenitePlant],
  IlmeniteReduction: ["ilmenite-reduction", ilmenitePlant],
  ReceiverPlant: ["receiver-plant", processHardware],
  SublimationCamp: ["sublimation-camp", processHardware],
  PowerHub: ["power-hub", power],
  PolarPowerTowers: ["polar-power-towers", power],
  PolarNuclearStation: ["polar-nuclear-station", power],
  CryogenicFarm: ["cryogenic-farm", outpost],
  PolarCryogenicFarm: ["polar-cryogenic-farm", outpost],
  Habitat: ["habitat", outpost],
  PolarHabitat: ["polar-habitat", outpost],
  LandingSystem: ["landing-system", outpost]
};

export function attachHardware(scene: THREE.Group, level: DetailLevel): void {
  if (level === 0) return;
  const root = scene.children.find(child => Object.hasOwn(models, child.name));
  if (!root) return;
  const [id, build] = models[root.name];
  const kit = new DetailKit(scene);
  build(kit, id);
  kit.attach(inspectionRange[level]);
}

/** Preserve the authored signal materials. They carry live simulation values. */
export function finishEquipment(scene: THREE.Group, level: DetailLevel): void {
  const seen = new Set<THREE.MeshStandardMaterial>();
  scene.traverse(node => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      if (m.name === "Service hardware" || /_(StatusLight|HotMelt|WarmLight)$/.test(m.name)) continue;
      if (level >= 2 && mesh.geometry.hasAttribute("uv")) {
        if (/_(ThermalWhite|Insulation)$/.test(m.name)) {
          Object.assign(m, finishMaps("foil"));
          m.normalScale.setScalar(0.46);
        } else if (/_(Body|Vessel|Frame|Copper|CopperBus)$/.test(m.name)) {
          Object.assign(m, finishMaps("machined"));
          m.normalScale.setScalar(0.38);
        } else if (m.name.endsWith("_Photovoltaic")) {
          Object.assign(m, finishMaps("cells"));
          m.normalScale.setScalar(0.72);
        }
      }
      if (m.name.endsWith("_Glazing")) {
        m.color.set(0x1b3349);
        m.roughness = 0.105;
        m.metalness = 0.38;
        m.envMapIntensity = 1.65;
      } else if (/_(Body|Vessel|Frame|Copper|CopperBus)$/.test(m.name)) {
        m.envMapIntensity = 1.25;
        m.roughness = Math.max(0.24, m.roughness - 0.065);
      } else if (m.name.endsWith("_ThermalWhite")) {
        m.color.set(0xe4e7e5);
        m.roughness = 0.49;
      }
    }
  });
}
