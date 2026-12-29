// Runs in the browser: builds each colony model with the game's own code and
// hands it back as an uncompressed GLB. See export.mjs.
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { expedition } from "@colony/assets.js";
import { makeArrival } from "@colony/arrival.js";
import { clvModel, loadCLV } from "@colony/clv.js";
import { makeFreighter } from "@colony/supply-rig.js";

const joints = {
  Crew_Head: [1], Crew_LegL: [2], Crew_ShinL: [2, 0], Crew_FootL: [2, 0, 0], Crew_ArmL: [3], Crew_ForearmL: [3, 0],
  Crew_LegR: [4], Crew_ShinR: [4, 0], Crew_FootR: [4, 0, 0], Crew_ArmR: [5], Crew_ForearmR: [5, 0]
};
const groups = (node) => node.children.filter((child) => child.isGroup);

const builders = {
  async astronaut() {
    const { suit } = await expedition();
    for (const [name, path] of Object.entries(joints)) path.reduce((node, i) => groups(node)[i], suit).name = name;
    return suit;
  },
  pressurizedRover: async () => (await expedition()).car,
  async openRover() {
    const rover = clvModel(await loadCLV());
    for (const name of ["pilot", "helmet"]) rover.getObjectByName(name)?.removeFromParent();
    return rover;
  },
  async crewLander() {
    const scene = new THREE.Scene();
    makeArrival(scene, () => 0, await expedition());
    return scene.getObjectByName("ARGO 02 • crew ferry");
  },
  cargoLander: async () => makeFreighter()
};

/** Fold the suit's fixed sub-assemblies into the joint that carries them. */
function foldFixed(root) {
  const fixed = [];
  root.traverse((node) => { if (node.isGroup && node !== root && !node.name.startsWith("Crew_")) fixed.push(node); });
  for (const group of fixed.reverse()) {
    group.updateMatrix();
    for (const mesh of [...group.children]) {
      mesh.updateMatrix();
      mesh.geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix.premultiply(group.matrix));
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      group.parent.add(mesh);
    }
    group.removeFromParent();
  }
}

/** One material for a jointed model: metalness, roughness, and glow move to a small strip of texture. */
function onePaint(root) {
  const paints = [];
  root.traverse((mesh) => {
    if (mesh.isMesh && !paints.includes(mesh.material)) paints.push(mesh.material);
  });
  const strip = (pick) => {
    const canvas = document.createElement("canvas");
    canvas.width = 4 * paints.length;
    canvas.height = 4;
    const context = canvas.getContext("2d");
    paints.forEach((paint, i) => {
      context.fillStyle = pick(paint);
      context.fillRect(4 * i, 0, 4, 4);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    return texture;
  };
  const byte = (value) => Math.round(255 * value);
  const surface = strip((p) => `rgb(255,${byte(p.isMeshBasicMaterial ? 1 : p.roughness)},${byte(p.isMeshBasicMaterial ? 0 : p.metalness)})`);
  const glow = strip((p) => (p.isMeshBasicMaterial ? "#fff" : "#000"));
  const shared = new THREE.MeshStandardMaterial({
    name: "Colony_Finish", vertexColors: true, metalness: 1, roughness: 1, metalnessMap: surface, roughnessMap: surface,
    emissive: 0xffffff, emissiveMap: glow
  });
  root.traverse((node) => {
    const meshes = node.children.filter((child) => child.isMesh);
    if (meshes.length === 0) return;
    const parts = meshes.map((mesh) => {
      const geometry = mesh.geometry.clone();
      const u = (paints.indexOf(mesh.material) + 0.5) / paints.length;
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => [u, 0.5]).flat(), 2));
      return geometry;
    });
    node.remove(...meshes);
    node.add(new THREE.Mesh(mergeGeometries(parts), shared));
  });
}

function tidy(root) {
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.visible = true;
  const hidden = [];
  root.traverse((node) => {
    // The simulator draws its own exhaust.
    if (!node.visible || node.material?.blending === THREE.AdditiveBlending) hidden.push(node);
    node.userData = {};
    if (!node.isMesh) return;
    const { attributes } = node.geometry;
    // Signed bytes become floats here; the compressor packs them again.
    for (const name of ["normal", "color"]) {
      const source = attributes[name];
      if (source === undefined || (source.array instanceof Float32Array && !source.normalized)) continue;
      const out = new Float32Array(source.count * source.itemSize);
      for (let i = 0; i < source.count; i++) for (let k = 0; k < source.itemSize; k++) out[i * source.itemSize + k] = source.getComponent(i, k);
      node.geometry.setAttribute(name, new THREE.BufferAttribute(out, source.itemSize));
    }
    // Vertex colour in glTF cannot pass 1.
    attributes.color?.array.forEach((value, i, all) => { all[i] = Math.min(1, value); });
    node.geometry = mergeVertices(node.geometry);
  });
  for (const node of hidden) node.removeFromParent();
}

/**
 * Join vertices that share a cell this wide [m], a colour, a finish, and roughly a facing, and drop the
 * triangles that vanish. The study models carry millimetre fasteners the scene never comes close enough to show.
 */
function coarsen(geometry, cell) {
  const { position, normal, color, uv } = geometry.attributes;
  const first = new Map(), to = new Uint32Array(position.count), kept = [];
  for (let i = 0; i < position.count; i++) {
    const key = [
      ...[position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / cell)),
      ...[normal.getX(i), normal.getY(i), normal.getZ(i)].map((v) => Math.round(1.4 * v)),
      ...(color ? [color.getX(i), color.getY(i), color.getZ(i)].map((v) => Math.round(5 * Math.sqrt(v))) : []),
      uv ? Math.round(200 * uv.getX(i)) : 0
    ].join();
    if (!first.has(key)) {
      first.set(key, kept.length);
      kept.push(i);
    }
    to[i] = first.get(key);
  }
  const cellOf = kept.map((i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / cell)).join());
  const faces = [], seen = new Set();
  for (let i = 0; i < geometry.index.count; i += 3) {
    const face = [0, 1, 2].map((k) => to[geometry.index.getX(i + k)]);
    const cells = face.map((v) => cellOf[v]);
    if (new Set(cells).size < 3) continue;
    const id = [...face].sort().join();
    if (seen.has(id)) continue;
    seen.add(id);
    faces.push(...face);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, source] of Object.entries(geometry.attributes)) {
    const values = new Float32Array(kept.length * source.itemSize);
    kept.forEach((i, j) => { for (let k = 0; k < source.itemSize; k++) values[j * source.itemSize + k] = source.getComponent(i, k); });
    out.setAttribute(name, new THREE.BufferAttribute(values, source.itemSize));
  }
  return out.setIndex(faces);
}

window.exportModel = async (name, cell) => {
  const root = await builders[name]();
  root.name = name;
  tidy(root);
  if (name === "astronaut") foldFixed(root);
  if (name === "astronaut" || name === "pressurizedRover") onePaint(root);
  if (cell > 0) root.traverse((mesh) => { if (mesh.isMesh) mesh.geometry = coarsen(mesh.geometry, cell); });
  root.updateMatrixWorld(true);
  const glb = await new GLTFExporter().parseAsync(root, { binary: true });
  const bytes = new Uint8Array(glb);
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};
window.ready = true;
