import * as THREE from "three";
import { attachHardware, finishEquipment, inspectionRange, type DetailLevel } from "./detail";
import { loadModel } from "./loadModel";
import { MODEL_URLS } from "./modelFiles";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { enableBloom } from "../layers";

const URLS: Record<string, string> = {
  "equatorial.excavator": MODEL_URLS.excavator,
  "equatorial.hauler": MODEL_URLS.hauler,
  "equatorial.mre-reactor": MODEL_URLS.mreReactor,
  "equatorial.ilmenite-separator": MODEL_URLS.ilmeniteBeneficiation,
  "equatorial.ilmenite-reactor": MODEL_URLS.ilmeniteReduction,
  "equatorial.casting-yard": MODEL_URLS.castingYard,
  "equatorial.cryo-farm": MODEL_URLS.cryogenicFarm,
  "equatorial.power-hub": MODEL_URLS.powerHub,
  "equatorial.landing-system": MODEL_URLS.landingSystem,
  "equatorial.habitat": MODEL_URLS.habitat,
  "polar.ice-excavator": MODEL_URLS.polarExcavator,
  "polar.sublimation-camp": MODEL_URLS.sublimationCamp,
  "polar.receiver-sabatier": MODEL_URLS.receiverPlant,
  "polar.cryo-farm": MODEL_URLS.polarCryogenicFarm,
  "polar.power-towers": MODEL_URLS.polarPowerTowers,
  "polar.nuclear-station": MODEL_URLS.polarNuclearStation,
  "polar.habitat": MODEL_URLS.polarHabitat
};

// Keep one extra hierarchy per distinct equipment type. Clones share the
// mounted geometry but own visibility, materials and LOD state.
const detailed = new WeakMap<THREE.Group, THREE.Group>();
const templates = new Map<string, Promise<THREE.Group | null>>();

export type CustomAssetRenderStatus =
  | "loading"
  | "loaded"
  | "fallback"
  | "simplified";

function templateFor(kind: string): Promise<THREE.Group | null> {
  const existing = templates.get(kind);
  if (existing !== undefined) {
    return existing;
  }
  const url = URLS[kind];
  if (url === undefined) {
    return Promise.resolve(null);
  }
  const pending = loadModel(url)
    .then((gltf) => {
      const scene = gltf.scene;
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) {
          return;
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial) {
            material.envMapIntensity = Math.max(material.envMapIntensity, 0.55);
            if (
              material.name.endsWith("_StatusLight") ||
              material.name.endsWith("_WarmLight") ||
              material.name === "MRE_HotMelt"
            ) {
              enableBloom(mesh);
            }
          }
        }
      });
      return scene;
    })
    .catch((error: unknown) => {
      console.error(`[selene] failed to load custom asset ${kind}`, error);
      return null;
    });
  templates.set(kind, pending);
  return pending;
}

function placeholderModel(): {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const baseGeometry = new THREE.BoxGeometry(4.2, 1.8, 3.2);
  const baseMaterial = new THREE.MeshBasicMaterial({
    color: 0x74d8ff,
    wireframe: true,
    transparent: true,
    opacity: 0.72
  });
  const base = new THREE.Mesh(baseGeometry, baseMaterial);
  base.position.y = 0.95;
  const mastGeometry = new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8);
  const mastMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.62
  });
  const mast = new THREE.Mesh(mastGeometry, mastMaterial);
  mast.position.y = 2.8;
  const beaconGeometry = new THREE.OctahedronGeometry(0.42, 0);
  const beaconMaterial = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    wireframe: true,
    transparent: true,
    opacity: 0.9
  });
  const beacon = new THREE.Mesh(beaconGeometry, beaconMaterial);
  beacon.position.y = 4.1;
  group.add(base, mast, beacon);
  geometries.push(baseGeometry, mastGeometry, beaconGeometry);
  materials.push(baseMaterial, mastMaterial, beaconMaterial);
  return { group, geometries, materials };
}

/** A cached GLB instance with a selectable low-poly fallback at every stage. */
export class CustomAssetModel {
  readonly group = new THREE.Group();

  private materials: THREE.Material[] = [];
  private placeholderGeometries: THREE.BufferGeometry[] = [];
  private placeholderMaterials: THREE.Material[] = [];
  private placeholder: THREE.Group | null = null;
  private status: CustomAssetRenderStatus;
  private disposed = false;
  private enabled = true;
  private milling = false;

  constructor(
    kind: string,
    onReady: () => void,
    loadDetailed = true,
    detailLevel: DetailLevel = 2
  ) {
    const placeholder = placeholderModel();
    this.placeholder = placeholder.group;
    this.placeholderGeometries = placeholder.geometries;
    this.placeholderMaterials = placeholder.materials;
    this.status = loadDetailed ? "loading" : "simplified";
    this.group.userData.assetRenderStatus = this.status;
    this.group.add(placeholder.group);
    if (!loadDetailed) {
      this.applyEnabled();
      onReady();
      return;
    }
    void templateFor(kind).then((template) => {
      if (this.disposed) {
        return;
      }
      if (template === null) {
        this.setStatus("fallback");
        this.applyEnabled();
        onReady();
        return;
      }
      let source = template;
      if (detailLevel > 0) {
        let enhanced = detailed.get(template);
        if (!enhanced) {
          enhanced = cloneSkeleton(template) as THREE.Group;
          attachHardware(enhanced, 2);
          detailed.set(template, enhanced);
        }
        source = enhanced;
      }
      const scene = cloneSkeleton(source) as THREE.Group;
      scene.traverse((object) => {
        if (object instanceof THREE.LOD && object.name === "Inspection detail") {
          object.levels[1].distance = inspectionRange[detailLevel];
        }
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) {
          return;
        }
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((material) => material.clone());
          this.materials.push(...mesh.material);
        } else {
          mesh.material = mesh.material.clone();
          this.materials.push(mesh.material);
        }
      });
      finishEquipment(scene, detailLevel);
      this.removePlaceholder();
      this.group.add(scene);
      this.setMilling(this.milling);
      this.setStatus("loaded");
      this.applyEnabled();
      onReady();
    });
  }

  get renderStatus(): CustomAssetRenderStatus {
    return this.status;
  }

  /** The separation plant carries a mill only when it is fed crushed rock. */
  setMilling(milling: boolean): void {
    this.milling = milling;
    const mill = this.group.getObjectByName("ILM_MillRoot");
    if (mill !== undefined) {
      mill.visible = milling;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.applyEnabled();
  }

  dispose(): void {
    this.disposed = true;
    for (const material of this.materials) {
      material.dispose();
    }
    this.removePlaceholder();
    this.materials = [];
    this.group.clear();
  }

  private applyEnabled(): void {
    for (const material of [...this.materials, ...this.placeholderMaterials]) {
      material.transparent = !this.enabled;
      material.opacity = this.enabled ? 1 : 0.28;
      material.depthWrite = this.enabled;
      material.needsUpdate = true;
    }
  }

  private setStatus(status: CustomAssetRenderStatus): void {
    this.status = status;
    this.group.userData.assetRenderStatus = status;
  }

  private removePlaceholder(): void {
    if (this.placeholder === null) {
      return;
    }
    this.group.remove(this.placeholder);
    for (const geometry of this.placeholderGeometries) {
      geometry.dispose();
    }
    for (const material of this.placeholderMaterials) {
      material.dispose();
    }
    this.placeholderGeometries = [];
    this.placeholderMaterials = [];
    this.placeholder = null;
  }
}
