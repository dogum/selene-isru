// @vitest-environment node
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CAMERA_POSES, earthDirection, type CameraPose } from "../src/viewer/bindings";
import { frameEquipment } from "../src/viewer/framing";
import { Sky } from "../src/viewer/sky";

function box(parent: THREE.Group, size: THREE.Vector3Tuple, center: THREE.Vector3Tuple) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size));
  mesh.position.set(...center);
  parent.add(mesh);
  return mesh;
}

// Keep the articulated anchors and dimensions that make these rigs difficult
// to frame without decoding a second set of GLBs in the camera tests.
function towers() {
  const rig = new THREE.Group();
  rig.position.set(0, 9, -57);
  for (const x of [-18, 0, 18]) {
    const z = x === 0 ? 0 : -3.2;
    box(rig, [1.6, 13, 1.6], [x, 6.5, z]);
    box(rig, [7.8, 1.4, 6.8], [x, 13.7, z]).rotation.y = x / 50;
  }
  return rig;
}

function excavator() {
  const carrier = new THREE.Group(), rig = new THREE.Group(), boom = new THREE.Group();
  carrier.position.set(-45, 0.3, 3);
  carrier.rotation.y = -2.1;
  carrier.add(rig);
  box(rig, [4.4, 1.8, 2.8], [0, 0.9, 0]);
  boom.position.set(1.1, 1.4, 0);
  boom.rotation.z = 0.68;
  rig.add(boom);
  box(boom, [5, 0.65, 0.6], [2.5, 0, 0]);
  box(boom, [1, 1.4, 2.3], [5, -0.6, 0]);
  return rig;
}

// Project actual mesh vertices through a camera, independently of the
// bounding-box solver. Coordinates below are CSS pixels from the upper left.
function project(rig: THREE.Group, pose: CameraPose, width: number, height: number) {
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.18, 1400);
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld();
  rig.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3(), v = new THREE.Vector3();
  rig.traverseVisible(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const vertices = node.geometry.getAttribute("position");
    for (let i = 0; i < vertices.count; i++) {
      v.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld).project(camera);
      bounds.expandByPoint(v.set((1 + v.x) * width / 2, (1 - v.y) * height / 2, v.z));
    }
  });
  return bounds;
}

const back = (p: CameraPose) => new THREE.Vector3(...p.position).sub(new THREE.Vector3(...p.target));

describe("equipment camera", () => {
  const layouts = [
    { name: "desktop inspector", width: 1120, height: 776, inspector: true, mobile: false, right: 362 },
    { name: "unobstructed desktop", width: 1120, height: 776, inspector: false, mobile: false, right: 0 },
    { name: "tall tablet", width: 690, height: 1280, inspector: true, mobile: true, right: 370 },
    { name: "tablet side panel", width: 768, height: 980, inspector: true, mobile: true, right: 370 },
    { name: "phone bottom sheet", width: 390, height: 800, inspector: true, mobile: true, right: 0 },
    { name: "unobstructed phone", width: 390, height: 800, inspector: false, mobile: true, right: 0 }
  ];
  for (const [name, build, pose] of [
    ["rim towers", towers, CAMERA_POSES.polar.towers],
    ["moving excavator", excavator, CAMERA_POSES.equatorial.excavator]
  ] as const) {
    it.each(layouts)(`frames the ${name} with $name`, ({ width, height, inspector, mobile, right }) => {
      const rig = build();
      const fit = frameEquipment(rig, pose, 42, width, height, inspector, mobile);
      expect(back(fit).normalize().dot(back(pose).normalize())).toBeCloseTo(1, 8);
      expect(back(fit).length()).toBeLessThanOrEqual(250); // OrbitControls limit
      const { min, max } = project(rig, fit, width, height);
      const sheet = mobile && inspector && right === 0;
      const top = height * (sheet ? 0.12 : 0.09);
      const bottom = height * (sheet ? 0.41 : 0.95);
      expect(min.z).toBeGreaterThan(-1);
      expect(max.z).toBeLessThan(1);
      expect(min.x).toBeGreaterThanOrEqual(0.03 * width);
      expect(max.x).toBeLessThanOrEqual(width - right - 0.03 * width);
      expect(min.y).toBeGreaterThanOrEqual(top - 0.001);
      expect(max.y).toBeLessThanOrEqual(bottom + 0.001);
      // A faraway speck would also pass the containment checks.
      expect(Math.max((max.x - min.x) / (width - right), (max.y - min.y) / (bottom - top)))
        .toBeGreaterThan(0.7);
    });
  }

  it("ignores concealed equipment, refits on deployment and preserves the bookmark when empty", () => {
    const pose = CAMERA_POSES.equatorial.station;
    const rig = new THREE.Group(), wing = new THREE.Group();
    const fit = () => frameEquipment(rig, pose, 42, 1024, 768, true, false);
    expect(fit()).toEqual(pose);
    box(rig, [4, 5, 4], [0, 2.5, 0]);
    const folded = fit();
    rig.add(wing);
    box(wing, [19, 2, 0.2], [11, 3, 0]);
    wing.visible = false;
    expect(fit()).toEqual(folded);
    wing.visible = true;
    expect(back(fit()).length()).toBeGreaterThan(back(folded).length() * 1.5);
    rig.visible = false;
    expect(fit()).toEqual(pose);
    rig.visible = true;
    expect(frameEquipment(rig, pose, 42, 0, 768, false, false)).toEqual(pose);
  });
});

it("keeps Earth and stars at infinity, gates stars by illumination and hides the sky in the planner", () => {
  const low = earthDirection("equatorial", null), polar = earthDirection("polar", null);
  const sky = new Sky(), stars = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.18, 1400);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  const earth = sky.group.getObjectByName("Earth")!;
  const direction = () => earth.getWorldPosition(new THREE.Vector3()).sub(camera.position);
  try {
    sky.frame(camera, sun, stars, low);
    expect(sky.group.visible).toBe(true);
    expect(stars.visible).toBe(false);
    const origin = direction();
    expect(origin.length()).toBeLessThan(camera.far);
    expect(origin.z).toBeLessThan(0);
    camera.position.set(-150, 43, -72);
    sun.intensity = 0.05;
    sky.frame(camera, sun, stars, low);
    expect(direction().distanceTo(origin)).toBeLessThan(1e-8);
    expect(stars.position.equals(camera.position)).toBe(true);
    expect(stars.visible).toBe(true);
    sky.frame(camera, sun, stars, polar);
    expect(direction().angleTo(origin)).toBeGreaterThan(0.05);
    expect(direction().length()).toBeCloseTo(origin.length(), 6);
    expect(earth.getWorldDirection(new THREE.Vector3()).dot(direction().normalize())).toBeCloseTo(-1, 6);
    sky.frame(new THREE.OrthographicCamera(), sun, stars, polar);
    expect(sky.group.visible).toBe(false);
    expect(stars.visible).toBe(false);
    sky.frame(camera, sun, stars, low);
    expect(sky.group.visible && stars.visible).toBe(true);
    expect(direction().distanceTo(origin)).toBeLessThan(1e-8);
  } finally {
    sky.dispose();
  }
});
