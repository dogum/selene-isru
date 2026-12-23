import * as THREE from "three";
import { attachHardware, finishEquipment, type DetailLevel } from "./detail";
import { loadModel } from "./loadModel";
import { MODEL_URLS } from "./modelFiles";
import { disposeObject } from "../dioramas/shared";
import { enableBloom } from "../layers";

export type EquatorialEquipmentKey =
  | "excavator"
  | "hauler"
  | "castingYard"
  | "separator"
  | "reactor"
  | "tanks"
  | "station"
  | "pad"
  | "habitat";

const URLS: Record<EquatorialEquipmentKey, string> = {
  excavator: MODEL_URLS.excavator,
  hauler: MODEL_URLS.hauler,
  castingYard: MODEL_URLS.castingYard,
  separator: MODEL_URLS.ilmeniteBeneficiation,
  reactor: MODEL_URLS.ilmeniteReduction,
  tanks: MODEL_URLS.cryogenicFarm,
  station: MODEL_URLS.powerHub,
  pad: MODEL_URLS.landingSystem,
  habitat: MODEL_URLS.habitat
};

const LABELS: Record<EquatorialEquipmentKey, string> = {
  excavator: "Excavation rover EX-01",
  hauler: "Regolith hauler HV-01",
  castingYard: "Slag casting yard CY-01",
  separator: "Ilmenite separation plant ILM-01",
  reactor: "Ilmenite reduction plant ILM-02",
  tanks: "Cryogenic storage farm CR-01",
  station: "Hybrid power hub PW-01",
  pad: "Landing system LP-01",
  habitat: "Shielded habitat HAB-01"
};


/** Shared runtime wrapper for the reproducibly generated equatorial GLBs. */
export class EquatorialEquipmentAsset {
  readonly group = new THREE.Group();
  readonly key: EquatorialEquipmentKey;

  private scene: THREE.Group | null = null;
  private loaded = false;
  private disposed = false;

  constructor(key: EquatorialEquipmentKey, onReady: () => void, detailLevel: DetailLevel) {
    this.key = key;
    this.group.name = LABELS[key];
    this.group.userData.assetKey = key;

    loadModel(URLS[key])
      .then((gltf) => {
        const scene = gltf.scene;
        if (this.disposed) {
          disposeObject(scene);
          return;
        }
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) {
            return;
          }
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const material of materials) {
            if (!(material instanceof THREE.MeshStandardMaterial)) {
              continue;
            }
            material.envMapIntensity = Math.max(material.envMapIntensity, 0.55);
            if (/_(StatusLight|WarmLight|HotMelt)$/.test(material.name)) {
              enableBloom(mesh);
            }
          }
        });
        finishEquipment(scene, detailLevel);
        attachHardware(scene, detailLevel);
        this.scene = scene;
        this.group.add(scene);
        this.loaded = true;
        onReady();
      })
      .catch((error: unknown) => {
        if (this.disposed) {
          return;
        }
        console.error(`[selene] failed to load the ${key} asset`, error);
        this.group.userData.assetLoadError = true;
        onReady();
      });
  }

  get ready(): boolean {
    return this.loaded;
  }

  node(name: string): THREE.Object3D | null {
    return this.scene?.getObjectByName(name) ?? null;
  }

  nodes(prefix: string): THREE.Object3D[] {
    const found: THREE.Object3D[] = [];
    this.scene?.traverse((object) => {
      if (object.name.startsWith(prefix)) {
        found.push(object);
      }
    });
    return found;
  }

  materials(name: string): THREE.MeshStandardMaterial[] {
    const found = new Set<THREE.MeshStandardMaterial>();
    this.scene?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial && material.name === name) {
          found.add(material);
        }
      }
    });
    return [...found];
  }

  dispose(): void {
    this.disposed = true;
  }
}
