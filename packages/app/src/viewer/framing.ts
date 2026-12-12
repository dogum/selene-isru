import * as THREE from "three";
import type { CameraPose } from "./bindings";

/**
 * Fit the visible rig into the available part of the viewport. A single world
 * bounding sphere wastes most of the image on long, low rigs and ignores the
 * foreshortening of a boom near the camera. Solve both frustum inequalities
 * for each projected box corner, preserving the authored viewing direction.
 */
export function frameEquipment(
  asset: THREE.Object3D, pose: CameraPose, fov: number, width: number, height: number,
  inspector: boolean, mobile: boolean
): CameraPose {
  if (width < 1 || height < 1) return pose;
  const back = new THREE.Vector3(...pose.position).sub(new THREE.Vector3(...pose.target)).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  // Selection reaches the store before React lays out the inspector. Reserve
  // the panel and its inset here on the very first click as well.
  const portraitPanel = inspector && mobile && width <= 680;
  const inset = inspector && !portraitPanel ? Math.min(mobile ? 370 : 362, width * 0.55) : 0;
  const left = -0.92 * tan * width / height;
  const edge = tan * (0.92 * width - 2 * inset) / height;
  const top = tan * (portraitPanel ? 0.70 : inspector ? 0.6 : 0.79);
  const bottom = tan * (portraitPanel ? 0.18 : -0.86);
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, front = -Infinity, rear = Infinity;
  const point = new THREE.Vector3();
  asset.updateWorldMatrix(true, true);
  asset.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const g = object.geometry;
    if (g.boundingBox === null) g.computeBoundingBox();
    const box = g.boundingBox!;
    if (box.isEmpty()) return;
    for (let i = 0; i < 8; i++) {
      point.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      point.applyMatrix4(object.matrixWorld);
      const x = point.dot(right), y = point.dot(up), z = point.dot(back);
      xMin = Math.min(xMin, x + left * z);
      xMax = Math.max(xMax, x + edge * z);
      yMin = Math.min(yMin, y + bottom * z);
      yMax = Math.max(yMax, y + top * z);
      front = Math.max(front, z);
      rear = Math.min(rear, z);
    }
  });
  if (!Number.isFinite(front)) return pose;
  const distance = Math.max(front + 2, (xMax - xMin) / (edge - left), (yMax - yMin) / (top - bottom));
  const position = right.multiplyScalar((xMin + xMax - distance * (left + edge)) / 2)
    .addScaledVector(up, (yMin + yMax - distance * (bottom + top)) / 2)
    .addScaledVector(back, distance);
  const target = position.clone().addScaledVector(back, -Math.max(4, distance - (front + rear) / 2));
  return { position: position.toArray(), target: target.toArray() };
}
