/**
 * Conceptual service fittings in the source generators' Z-up metre coordinates.
 * Keep rigid pipe ends on their respective side of each animated interface.
 */
import type { DetailKit, Finish, Point } from "./kit";

export const X: Point = [1, 0, 0];
export const Y: Point = [0, 1, 0];
export const Z: Point = [0, 0, 1];
export const sides = [-1, 1];
export const tau = 2 * Math.PI;

export function polar(x: number, y: number, z: number, radius: number, angle: number): Point {
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z];
}

function offset(p: Point, axis: Point, length: number): Point {
  return [p[0] + length * axis[0], p[1] + length * axis[1], p[2] + length * axis[2]];
}

// Short machined collars on existing lines. Axes are unit length.
export function sleeve(d: DetailKit, p: Point, axis: Point, radius: number, length: number, finish: Finish, n = 12): void {
  d.rod(offset(p, axis, -length / 2), offset(p, axis, length / 2), radius, finish, n);
}

export function flange(d: DetailKit, p: Point, axis: Point, radius: number, bolts = 6): void {
  const depth = radius * 0.17;
  sleeve(d, p, axis, radius * 0.94, depth * 1.4, "rubber");
  for (const sign of sides) {
    sleeve(d, offset(p, axis, sign * depth * 0.72), axis, radius, depth, "steel", 16);
  }
  for (let i = 0; i < bolts; i++) {
    const x = Math.cos(i * tau / bolts) * radius * 0.81;
    const y = Math.sin(i * tau / bolts) * radius * 0.81;
    const q = offset(offset(p, axis === X ? Y : X, x), axis === Z ? Y : Z, y);
    sleeve(d, q, axis, radius * 0.086, depth * 3.36, "dark", 6);
  }
}

// All handwheels face the service side (-Y). The GLBs already have spokes
// on the animated wheels, so only add the lock nut and eccentric grip there.
export function handle(d: DetailKit, p: Point, r: number, existing = false): void {
  if (!existing) {
    d.ring(p, Y, r, r * 0.115, "red", 18);
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3;
      const radial: Point = [Math.cos(a), 0, Math.sin(a)];
      d.rod(offset(p, radial, r * 0.17), offset(p, radial, r), r * 0.078, "steel", 6);
    }
  }
  sleeve(d, p, Y, r * 0.26, r * 0.47, "steel", 10);
  sleeve(d, offset(p, Y, -r * 0.28), Y, r * 0.145, r * 0.17, "dark", 6);
  const rim = offset(p, X, r);
  d.rod(rim, offset(rim, Y, -r * 0.53), r * 0.078, "steel", 8);
  sleeve(d, offset(rim, Y, -r * 0.41), Y, r * 0.112, r * 0.3, "rubber", 8);
}

// The lower rail sits below the embossed circuit strips on each source panel.
export function controls(d: DetailKit, x: number, faceY: number, z: number): void {
  const p: Point = [x, faceY - 0.012, z - 0.314];
  d.box(p, [0.528, 0.032, 0.12], "steel", 0.009);
  for (let i = 0; i < 5; i++) {
    const socket = offset(offset(p, X, (i - 2) * 0.102), Y, -0.023);
    sleeve(d, socket, Y, 0.038, 0.03, "dark", 8);
    d.rod(offset(socket, Y, -0.012), offset(socket, Y, -0.045), 0.024, i === 4 ? "red" : "ceramic", 8);
  }
}

function reactor(d: DetailKit): void {
  d.mount("MRE_Reactor");
  // Twin copper conductors clear the outer handrail. Each pair terminates
  // at the existing low bus and a stack of ceramic feedthroughs on the lid.
  for (const s of sides) {
    const x = 3.03 * s;
    for (const y of [0.6, 0.91]) {
      const edge = 1.06 * s;
      sleeve(d, [edge, y, 5.32], Z, 0.089, 0.4, "ceramic");
      for (let i = 0; i < 4; i++) {
        sleeve(d, [edge, y, 5.24 + i * 0.066], Z, 0.131, 0.028, "ceramic");
      }
      d.box([edge, y, 5.526], [0.2, 0.19, 0.074], "copper", 0.01);
      sleeve(d, [edge, y, 5.588], Z, 0.057, 0.06, "steel", 6);
      d.box([2.05 * s, y, 5.525], [1.97, 0.114, 0.071], "copper");
      d.box([x, y, 3.58], [0.076, 0.106, 3.9], "copper");
      d.box([2.755 * s, y, 1.64], [0.62, 0.114, 0.083], "copper");
      for (const z of [1.71, 5.45]) {
        d.box([x, y, z], [0.13, 0.15, 0.18], "dark", 0.012);
        sleeve(d, [x + s * 0.07, y, z], X, 0.039, 0.037, "steel", 6);
      }
    }
    for (const z of [2.07, 3.76, 4.82]) {
      d.box([x, 0.755, z], [0.176, 0.548, 0.096], "ceramic", 0.013);
      for (const y of [0.6, 0.91]) sleeve(d, [x + s * 0.096, y, z], X, 0.032, 0.032, "dark", 6);
    }
    d.rod([x, 0.755, 2.07], [2.55 * s, 0.755, 2.07], 0.061, "steel", 10);
    d.rod([x, 0.755, 3.76], [2.01 * s, 0.755, 3.76], 0.045, "ceramic", 10);
    d.rod([x, 0.755, 4.82], [1.6 * s, 0.755, 4.82], 0.041, "steel", 10);
    // Textured ladder grips and brackets to the service deck.
    d.rod([s * 0.34, -2.98, 2.078], [s * 0.34, -2.73, 2.078], 0.046, "steel", 8);
    for (let i = 0; i < 7; i++) sleeve(d, [s * 0.194, -2.98, 0.58 + 0.24 * i], X, 0.042, 0.18, "rubber", 8);
  }

  // Tapering throat, bolted crown and instrument ties.
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24;
    if (Math.sin(a) > 0.3 && Math.sin(a) < 0.78) continue;
    sleeve(d, polar(0, 0, 5.199, 1.321, a), Z, 0.051, 0.054, "steel", 6);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    if (i !== 9) {
      for (const z of [2.567, 3.415]) for (const side of sides) {
        const pt = offset(polar(0, 0, z, 2.245, a), [-Math.sin(a), Math.cos(a), 0], side * 0.234);
        sleeve(d, pt, [Math.cos(a), Math.sin(a), 0], 0.031, 0.044, "steel", 6);
      }
    }
    for (const z of [0.956, 1.034, 1.112]) {
      d.box(polar(0, 0, z, 2.345, a), [0.031, 0.307, 0.043], "dark", 0, [0, 0, a]);
    }
  }

  // Instrument bezel and fixed scale, with the needle on its original pivot.
  const dial: Point = [1.36, -2.156, 3.72];
  d.ring(dial, Y, 0.282, 0.023, "steel", 28);
  for (let i = -6; i <= 6; i++) {
    const angle = i * 0.17;
    d.box([dial[0] + 0.221 * Math.sin(angle), -2.158, dial[2] + 0.221 * Math.cos(angle)],
      [0.014, 0.01, i % 3 === 0 ? 0.069 : 0.034], i > 4 ? "red" : "dark", 0, [0, angle, 0]);
  }
  d.rod([1.36, -2.06, 3.72], [1.19, -1.69, 3.72], 0.084, "steel");
  d.rod([-1.3, -2.03, 4.11], [-1.08, -1.69, 4.11], 0.088, "steel");
  d.hose([[1.36, -2.05, 3.5], [1.36, -2.01, 3.38], [1.4, -1.78, 3.31], [1.22, -1.67, 3.26]], 0.031, "copper");
  sleeve(d, [0, -2.364, 3], Y, 0.062, 0.13, "steel");
  handle(d, [0, -2.43, 3], 0.217);
  for (const z of [2.59, 3.41]) {
    sleeve(d, [-0.415, -2.299, z], Z, 0.045, 0.18, "steel");
    d.box([0.412, -2.299, z], [0.109, 0.061, 0.135], "steel", 0.012);
  }
  controls(d, -3, -1.13, 1.28);

  // The right bus link ends above the apron. Seat the exposed termination
  // on a ceramic pedestal and give its return lead a strain relief.
  d.box([3, -0.72, 0.571], [0.427, 0.452, 0.14], "dark", 0.022);
  sleeve(d, [3, -0.72, 1.072], Z, 0.125, 0.973, "ceramic", 16);
  for (let j = 0; j < 6; j++) {
    sleeve(d, [3, -0.72, 0.733 + 0.128 * j], Z, 0.191, 0.059, "ceramic", 16);
  }
  d.box([3, -0.72, 1.59], [0.337, 0.36, 0.239], "copper", 0.027);
  for (const dx of [-0.088, 0.088]) {
    sleeve(d, [3 + dx, -0.72, 1.736], Z, 0.05, 0.062, "steel", 6);
  }
  d.hose([[3.08, -0.72, 1.585], [3.33, -0.71, 1.585], [3.37, -0.54, 1.616],
    [3.37, 0.317, 1.617], [3.282, 0.6, 1.642], [3.026, 0.6, 1.642]], 0.057, "rubber");
  sleeve(d, [3.183, -0.72, 1.585], X, 0.097, 0.098, "steel");
  // Parallel temperature pickups under the crown flange.
  for (const s of sides) {
    for (const a of [0.31, 0.72, 1.07]) {
      const theta = s < 0 ? Math.PI + a : -a;
      const radial: Point = [Math.cos(theta), Math.sin(theta), 0];
      d.rod(polar(0, 0, 4.59, 1.968, theta), polar(0, 0, 4.59, 2.243, theta), 0.068, "steel", 10);
      sleeve(d, polar(0, 0, 4.59, 2.19, theta), radial, 0.096, 0.078, "gold", 6);
      d.hose([polar(0, 0, 4.59, 2.227, theta), polar(0, 0, 4.733, 2.267, theta),
        polar(0, 0, 5.027, 1.86, theta), polar(0, 0, 5.052, 1.46, theta)], 0.031, "rubber");
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = tau * (i + 0.5) / 6;
    for (let j = 0; j < 5; j++) {
      const p = polar(0, 0, 0.616, 3.65, a);
      sleeve(d, polar(p[0], p[1], p[2], 0.387, a + j * tau / 5), Z, 0.044, 0.065, "dark", 6);
    }
  }

  // Insulation joints on the inclined O2 pipe and insulated tap.
  const line = (t: number): Point => [-1.45 - t * 1.8, 1.72, 4.3 - 3.2 * t];
  for (const t of [0.02, 0.35, 0.71, 0.93]) {
    d.rod(line(t), line(t + 0.027), 0.154, "steel", 16);
    d.rod(line(t + 0.009), line(t + 0.017), 0.16, "dark", 16);
  }
  d.rod(line(0), [-1.29, 1.54, 4.41], 0.118, "gold");
  sleeve(d, [-3.25, 1.72, 0.51], Z, 0.235, 0.25, "dark");
  d.rod([-3.25, 1.64, 0.92], [-3.25, 1.18, 0.92], 0.11, "steel");
  flange(d, [-3.25, 1.395, 0.92], Y, 0.178);
  handle(d, [-3.25, 1.16, 0.92], 0.194);
  const tap = (t: number): Point => [2.02 + t * 1.16, -1.05 - t * 0.6, 1.42 - t * 0.56];
  for (const t of [0.2, 0.57, 0.89]) d.rod(tap(t), tap(t + 0.068), 0.223, "steel", 16);
  d.rod([2.52, -1.311, 1.36], [2.52, -1.52, 1.36], 0.095, "steel");

  // Drive motor cooling fins and electrical connection.
  for (let i = 0; i < 5; i++) sleeve(d, [0.825 + 0.041 * i, -0.82, 5.62], X, 0.253, 0.018, "steel", 16);
  d.hose([[1.01, -0.82, 5.62], [1.175, -0.82, 5.62], [1.182, -0.8, 5.34], [1.06, -0.8, 5.16]], 0.045, "rubber");
  d.mount("MRE_FeedGate");
  d.box([0, -0.912, 5.62], [0.828, 0.042, 0.11], "steel", 0.012);
  for (const x of [-0.346, 0, 0.346]) sleeve(d, [x, -0.947, 5.62], Y, 0.039, 0.042, "dark", 6);
  d.mount("MRE_GaugeNeedle");
  sleeve(d, [1.36, -2.195, 3.72], Y, 0.039, 0.101, "dark", 10);
  d.mount("MRE_TapValve");
  handle(d, [2.52, -1.52, 1.36], 0.36, true);
}

function castingYard(d: DetailKit): void {
  d.mount("CastingYard");
  for (const s of sides) {
    const railY = 2.35 * s;
    // Gantry squaring braces, pinned base plates and bridge trolley.
    for (const side of sides) {
      const x = side * 3.7;
      d.box([x, railY, 0.447], [0.5, 0.48, 0.1], "steel", 0.018);
      for (const i of sides) for (const j of sides) {
        sleeve(d, [x + 0.173 * i, railY + 0.165 * j, 0.521], Z, 0.04, 0.065, "dark", 6);
      }
      d.rod([x, railY, 3.1], [side * 2.68, railY, 4.09], 0.073, "steel", 8);
      d.rod([x, railY, 3.39], [x, s * 1.7, 4.05], 0.061, "steel", 8);
      for (const z of [0.69, 0.84, 3.06]) sleeve(d, [x, railY, z], Z, 0.146, 0.081, z === 3.06 ? "steel" : "gold");
      d.box([side * 3.51, railY, 4.26], [0.14, 0.36, 0.28], "dark", 0.02);
    }
    d.rod([-3.7 * s, -2.35, 4.05], [-3.7 * s, 2.35, 4.05], 0.087, "steel");
    d.box([-0.8, railY, 4.294], [1.064, 0.546, 0.198], "dark", 0.024);
    for (const x of [-1.135, -0.465]) {
      sleeve(d, [x, railY + s * 0.19, 4.237], Y, 0.156, 0.224, "steel", 16);
      sleeve(d, [x, railY + s * 0.319, 4.237], Y, 0.062, 0.053, "gold", 8);
    }
    // Roller bearings, wear guards and load-bearing conveyor legs.
    const y = 1.55 + s * 0.746;
    d.box([1, y, 0.816], [5.894, 0.106, 0.165], "steel", 0.013);
    for (let i = 0; i < 12; i++) {
      const x = -1.55 + 0.47 * i;
      if (i === 11 && s > 0) continue; // Rear post at the discharge end.
      sleeve(d, [x, y, 0.86], Y, 0.095, 0.144, "dark", 10);
      sleeve(d, [x, y + s * 0.076, 0.86], Y, 0.046, 0.029, "steel", 6);
    }
    for (const x of [-1.64, 0.98, 3.41]) {
      d.box([x, y - s * 0.135, 0.509], [0.14, 0.133, 0.232], "steel");
      d.box([x, y - s * 0.135, 0.427], [0.261, 0.21, 0.064], "gold");
    }
    // The receiving cone is supported independently of the moving pour arm.
    const y0 = -0.45 + s * 0.91;
    d.box([-2.65, y0, 0.475], [0.665, 0.28, 0.162], "steel", 0.018);
    for (const dx of [-0.218, 0.218]) {
      d.rod([-2.65 + dx, y0, 0.47], [-2.65 + dx, y0, 1.45], 0.076, "steel", 8);
    }
    d.rod([-2.65, y0, 0.51], [-2.65, -0.45 + 0.606 * s, 0.846], 0.066, "dark", 8);
  }
  d.ring([-2.65, -0.45, 1.526], Z, 1.017, 0.048, "steel", 28);
  d.ring([-2.65, -0.45, 0.822], Z, 0.655, 0.042, "dark", 24);
  for (let i = 0; i < 14; i++) {
    const a = (i + 0.5) * tau / 14;
    sleeve(d, polar(-2.65, -0.45, 1.818, 1.169, a), [Math.cos(a), Math.sin(a), 0], 0.051, 0.071, "steel", 6);
  }
  // Festoon cable loops between carriers on the front rail.
  for (let i = 0; i < 5; i++) {
    const x = -0.79 + i * 0.825;
    d.hose([[x, -2.549, 4.1], [x + 0.15, -2.566, 3.55], [x + 0.4, -2.566, 3.42],
      [x + 0.675, -2.566, 3.55], [x + 0.825, -2.549, 4.1]], 0.033, "rubber");
    d.box([x + 0.825, -2.502, 4.1], [0.12, 0.156, 0.15], "dark");
  }
  d.hose([[3.335, -2.549, 4.1], [3.71, -2.54, 3.97], [3.75, -2.514, 2.235],
    [3.75, -2.368, 2.02], [3.75, -2.062, 1.892]], 0.037, "rubber");
  // Hoist end plates, gear housing, tackle block and curved load hook.
  for (const s of sides) {
    sleeve(d, [-0.8, s * 0.254, 3.93], Y, 0.337, 0.058, "steel", 20);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6;
      sleeve(d, [-0.8 + 0.252 * Math.cos(a), s * 0.295, 3.93 + 0.252 * Math.sin(a)], Y, 0.037, 0.04, "dark", 6);
    }
  }
  sleeve(d, [-0.8, -0.392, 3.93], Y, 0.193, 0.235, "blue", 16);
  for (let i = 0; i < 4; i++) sleeve(d, [-0.8, -0.329 - i * 0.044, 3.93], Y, 0.212, 0.018, "steel", 16);
  d.box([-0.8, 0, 2.31], [0.258, 0.164, 0.254], "gold", 0.031);
  sleeve(d, [-0.8, 0, 2.31], Y, 0.077, 0.21, "dark");
  d.hose([[-0.8, 0, 2.22], [-0.8, 0, 2.109], [-0.908, 0, 1.982], [-0.805, 0, 1.858],
    [-0.676, 0, 1.877], [-0.639, 0, 2.001]], 0.046, "steel");
  controls(d, 3.55, -2.28, 1.22);
  // The conveyor drive sits in line with roller eleven. The casing,
  // terminal block and cable occupy the aisle beyond the tilt envelope.
  const driveX = -1.55 + 10 * 0.47;
  d.box([driveX, 0.233, 0.468], [0.64, 0.813, 0.151], "steel", 0.019);
  for (const dx of [-0.149, 0.149]) {
    d.box([driveX + dx, 0.233, 0.586], [0.084, 0.502, 0.149], "dark");
  }
  sleeve(d, [driveX, 0.244, 0.809], Y, 0.242, 0.632, "blue", 18);
  for (let i = 0; i < 14; i++) {
    const a = i * tau / 14;
    d.box([driveX + 0.234 * Math.sin(a), 0.232, 0.809 + 0.234 * Math.cos(a)],
      [0.025, 0.481, 0.083], "steel", 0, [0, a, 0]);
  }
  sleeve(d, [driveX, 0.627, 0.86], Y, 0.147, 0.201, "dark", 16);
  flange(d, [driveX, 0.556, 0.86], Y, 0.194);
  d.box([driveX + 0.229, 0.261, 0.947], [0.166, 0.313, 0.214], "dark", 0.018);
  d.hose([[driveX + 0.245, 0.175, 0.926], [3.452, 0.003, 0.925], [3.453, -0.28, 0.61],
    [3.461, -1.175, 0.558], [3.478, -1.372, 0.714], [3.478, -1.522, 0.811]], 0.042, "rubber");
  for (const y of [-0.526, -1.04]) {
    d.box([3.46, y, 0.502], [0.139, 0.069, 0.211], "steel", 0.01);
  }
  // Flanged idler and reversible slide stops at each end of the bridge.
  for (const s of sides) {
    const y = s * 1.731;
    sleeve(d, [-0.8, y, 4.233], Y, 0.219, 0.144, "dark", 16);
    d.box([-0.8, y, 4.048], [0.377, 0.153, 0.196], "gold", 0.016);
    sleeve(d, [-0.8, y, 4.041], X, 0.054, 0.436, "steel", 8);
  }
  d.box([-0.803, -2.526, 4.089], [0.175, 0.152, 0.244], "steel", 0.013);
  d.hose([[-0.803, -2.522, 4.089], [-0.81, -2.187, 3.904], [-0.82, -1.706, 3.829],
    [-0.81, -0.767, 3.828], [-0.801, -0.453, 3.878]], 0.038, "rubber");

  d.mount("Casting_PourPivot");
  // Flexible control runs and refractory shroud rotate with the trunnion.
  sleeve(d, [-1.75, -0.45, 1.2], Y, 0.223, 0.56, "steel", 16);
  flange(d, [-1.75, -0.741, 1.2], Y, 0.236);
  for (const s of sides) {
    const y = -0.45 + s * 0.156;
    d.hose([[-1.73, y, 1.31], [-1.501, y, 1.41], [-0.71, y, 1.39], [0.128, y, 1.37],
      [0.34, y, 1.313], [0.4, y, 1.123]], 0.036, s < 0 ? "copper" : "foil");
  }
  for (const x of [-1.29, -0.741, -0.192]) {
    d.box([x, -0.45, 1.318 - (x + 0.74) * 0.024], [0.078, 0.423, 0.226], "steel", 0.017);
  }
  for (const z of [0.746, 1.068]) d.ring([0.4, -0.45, z], Z, 0.421, 0.033, "dark", 24);
}

function sublimation(d: DetailKit): void {
  const tents = [[-3.5, -1.5], [0, 1.35], [3.5, -1.2]];
  tents.forEach(([x, y], i) => {
    d.mount("Sublimation_Tent_0" + (i + 1));
    const face = y - 2.56;
    // Hinged airlock doors, cold-side viewport and manual locking mechanism.
    sleeve(d, [x, face, 0.98], Y, 0.326, 0.054, "dark", 24);
    sleeve(d, [x, face - 0.044, 0.98], Y, 0.294, 0.041, "ceramic", 24);
    sleeve(d, [x, face - 0.068, 1.063], Y, 0.136, 0.02, "steel", 20);
    sleeve(d, [x, face - 0.082, 1.063], Y, 0.105, 0.02, "glass", 20);
    d.box([x, face - 0.08, 0.861], [0.321, 0.047, 0.061], "dark", 0.009);
    sleeve(d, [x, face - 0.105, 0.861], Y, 0.047, 0.057, "steel", 6);
    for (const h of [0.835, 1.125]) {
      sleeve(d, [x - 0.371, face - 0.018, h], Z, 0.051, 0.128, "steel", 8);
      d.box([x - 0.31, face - 0.043, h], [0.153, 0.055, 0.066], "steel");
    }
    for (const s of sides) {
      d.box([x + s * 0.357, y - 2.053, 0.515], [0.153, 0.71, 0.223], "steel", 0.022);
    }
    d.ring([x, y - 2.29, 0.98], Y, 0.518, 0.026, "steel", 20);

    // Tie each dome rib into an independent hold-down shoe on the deck.
    for (let j = 0; j < 8; j++) {
      if (j === 6 || (i === 1 && (j === 1 || j === 2))) continue;
      const a = j * tau / 8;
      d.box(polar(x, y, 0.478, 1.77, a), [0.293, 0.215, 0.139], "steel", 0, [0, 0, a]);
      d.rod(polar(x, y, 0.512, 1.836, a), polar(x, y, 0.878, 1.669, a), 0.045, "gold", 8);
      sleeve(d, polar(x, y, 0.558, 1.86, a), Z, 0.037, 0.058, "dark", 6);
    }
    const port = x + 0.8;
    sleeve(d, [port, y, 2.467], Z, 0.212, 0.198, "steel", 16);
    sleeve(d, [port, y, 2.978], Z, 0.166, 0.064, "dark", 16);
    // A circumferential seam is captured beneath the radial ribs. Cable
    // exits and the ceramic top plate protect the pressure transducer.
    d.ring([x, y, 1.827], Z, 1.584, 0.029, "steel", 40);
    sleeve(d, [x, y, 2.615], Z, 0.32, 0.088, "dark", 20);
    sleeve(d, [x, y, 2.681], Z, 0.262, 0.062, "ceramic", 20);
    d.box([x, y, 2.761], [0.283, 0.17, 0.119], "gold", 0.012);
    d.hose([[x + 0.114, y, 2.765], [x + 0.322, y, 2.739],
      [x + 0.49, y, 2.627], [port - 0.095, y, 2.625]], 0.024, "rubber");
    for (let j = 0; j < 8; j++) {
      const a = tau * (j + 0.5) / 8;
      sleeve(d, polar(x, y, 2.727, 0.202, a), Z, 0.024, 0.046, "steel", 6);
    }
    // Route the high vapour return independently of the low collection branch.
    if (i === 1) {
      d.hose([[port, y, 2.811], [port, 1.639, 2.811], [0.35, 2.21, 2.811],
        [0.35, 2.833, 2.811], [0.35, 3, 2.674], [0.35, 3, 2.475]], 0.081, "foil");
      sleeve(d, [0.35, 2.492, 2.811], Y, 0.117, 0.083, "dark");
    } else {
      d.hose([[port, y, 2.855], [port, y + 0.26, 2.855], [port, y + 1.18, 2.855],
        [port, 1.474, 2.855], [port, 2.115, 2.855], [port, 2.45, 2.535],
        [port, 2.45, 1.731], [port, 2.45, 0.75]], 0.083, "foil");
      for (const yy of [y + 0.378, y + 1.263, 1.51, 1.96]) {
        sleeve(d, [port, yy, 2.855], Y, 0.107, 0.06, "dark");
      }
      flange(d, [port, 2.45, 1.52], Z, 0.139, 4);
      // Pipe trestle and sway brace connect to a bolted base.
      d.box([port, 1.5, 0.461], [0.317, 0.272, 0.122], "steel", 0.015);
      d.rod([port, 1.5, 0.49], [port, 1.5, 2.815], 0.046, "steel", 8);
      d.rod([port, 1.5, 2.017], [port, 1.96, 2.813], 0.036, "steel", 8);
      sleeve(d, [x, 1.206, 0.75], Y, 0.128, 0.127, "dark");
      sleeve(d, [x, 2.179, 0.75], Y, 0.128, 0.127, "steel");
    }
  });

  d.mount("SublimationCamp");
  controls(d, -4.8, 2.37, 1.26);
  for (const x of [-3.5, -2.7, 3.5, 4.3]) {
    sleeve(d, [x, 2.45, 0.75], X, 0.17, 0.241, "steel");
    d.box([x, 2.45, 0.504], [0.134, 0.216, 0.227], "dark");
  }
  flange(d, [4.645, 2.45, 0.75], X, 0.225);
  d.rod([4.3, 2.45, 1.193], [4.3, 2.058, 1.193], 0.065, "steel", 10);
  flange(d, [4.3, 2.27, 1.193], Y, 0.122, 4);
  handle(d, [4.3, 2.064, 1.193], 0.179);
  d.rod([0.35, 3.593, 2.294], [2.577, 3.593, 2.294], 0.088, "copper");
  for (let i = 0; i < 3; i++) {
    const x = 0.35 + i * 0.92;
    sleeve(d, [x, 3, 1.661], Z, 0.393, 0.103, "steel", 20);
    sleeve(d, [x, 3, 2.473], Z, 0.391, 0.077, "steel", 20);
    for (let j = 0; j < 4; j++) {
      sleeve(d, [x, 3, 1.743 + j * 0.065], Z, 0.413, 0.029, "dark", 20);
    }
    d.rod([x, 3.276, 2.294], [x, 3.593, 2.294], 0.08, "copper");
    d.rod([x, 2.678, 2.22], [x, 2.55, 2.22], 0.069, "steel");
    if (i > 0) sleeve(d, [x, 3, 2.563], Z, 0.137, 0.099, "dark");
    d.mount("Sublimation_ValvePivot_0" + (i + 1));
    handle(d, [x, 2.55, 2.22], 0.25, true);
    d.mount("SublimationCamp");
  }
  d.hose([[2.514, 3.593, 2.294], [2.704, 3.593, 2.294], [2.744, 3.53, 2.105],
    [2.744, 3.53, 1.541]], 0.091, "copper");
  d.box([1.3, 3, 0.449], [3.02, 1.55, 0.092], "steel");
}

function receiver(d: DetailKit): void {
  d.mount("ReceiverPlant");
  controls(d, -4.7, 2.19, 1.38);
  d.box([-4.7, 2.8, 0.447], [1.141, 0.963, 0.093], "steel");
  // Fixed supply conduit terminates at the circular base rather than
  // crossing the rotating receiver's upper works.
  d.hose([[-4.7, 2.31, 0.602], [-4.7, 1.869, 0.572], [-4.37, 1.461, 0.521],
    [-3.683, 1.11, 0.521], [-3.531, 1.068, 0.521]], 0.073, "rubber");
  d.box([-4.7, 1.912, 0.484], [0.211, 0.115, 0.158], "steel");
  d.mount("Receiver_DishPivot");
  const dish = (z: number, r: number, a: number) => polar(-2.4, -1.2, z, r, a);
  // Segmented collector plates between the cone struts. Keep the
  // self-luminous absorber ring and the central aperture unobstructed.
  for (let i = 0; i < 8; i++) {
    const a = tau * (i + 0.5) / 8;
    const radial: Point = [Math.cos(a), Math.sin(a), 0];
    const tangent: Point = [-Math.sin(a), Math.cos(a), 0];
    d.box(dish(0.999, 1.675, a), [0.735, 0.783, 0.062], "dark", 0.022, [0, 0, a]);
    for (let j = -2; j <= 2; j++) {
      d.box(offset(dish(1.033, 1.666, a), tangent, j * 0.135),
        [0.635, 0.109, 0.017], "blue", 0, [0, 0, a]);
    }
    d.rod(dish(1.017, 1.164, a), dish(1.017, 1.39, a), 0.042, "copper", 8);
    const bay = dish(0.718, 2.629, a);
    d.box(bay, [0.095, 0.447, 0.243], "steel", 0.017, [0, 0, a]);
    for (const side of sides) {
      sleeve(d, offset(offset(bay, tangent, 0.145 * side), radial, 0.069), radial, 0.058, 0.081, "dark", 8);
    }
    // Parallel sensor lines follow alternate support struts.
    const b = i * tau / 8;
    const foot = dish(1.03, 1.713, b);
    sleeve(d, foot, Z, 0.139, 0.128, "steel");
    if (i % 2 === 0) {
      const shim: Point = [-Math.sin(b), Math.cos(b), 0];
      d.hose([foot, offset(dish(1.15, 1.618, b), shim, 0.104),
        offset(dish(2.403, 0.666, b), shim, 0.104), dish(2.614, 0.59, b),
        dish(3.194, 0.385, b)], 0.031, "copper");
    }
  }
  for (const z of [1.28, 2.073, 2.884]) {
    const radius = 1.2 - (z - 0.95) * (0.86 / 2.4);
    d.ring([-2.4, -1.2, z], Z, radius + 0.009, 0.041, "steel", 32);
  }
  d.ring([-2.4, -1.2, 3.32], Z, 0.422, 0.049, "dark", 24);
  d.ring([-2.4, -1.2, 3.575], Z, 0.425, 0.037, "copper", 24);

  d.mount("Receiver_SabatierRoot");
  // The entire skid, including the coolant connections, disappears when
  // methane production is disabled. No lines bridge to the fixed plant.
  d.rod([1.163, 0.682, 1.022], [5.631, 0.682, 1.022], 0.104, "foil", 16);
  for (const x of [1.245, 5.554]) {
    flange(d, [x, 0.682, 1.022], X, 0.178);
    d.box([x, 0.682, 0.806], [0.159, 0.244, 0.257], "steel");
  }
  for (const x of [2.05, 3.4, 4.75]) {
    // Column unions, sight glass with a protective cage and front sample valve.
    for (const z of [0.876, 3.295]) {
      sleeve(d, [x, 1.9, z], Z, 0.548, 0.094, "steel", 28);
      sleeve(d, [x, 1.9, z], Z, 0.555, 0.022, "dark", 28);
    }
    d.rod([x, 1.474, 1.022], [x, 0.683, 1.022], 0.089, "foil");
    flange(d, [x, 1.163, 1.022], Y, 0.148, 4);
    sleeve(d, [x, 0.682, 1.157], Z, 0.083, 0.33, "steel");
    d.box([x, 0.682, 1.315], [0.205, 0.201, 0.158], "dark", 0.036);
    d.rod([x, 0.682, 1.316], [x, 0.466, 1.316], 0.049, "steel", 10);
    handle(d, [x, 0.466, 1.316], 0.148);
    d.box([x, 0.682, 0.797], [0.121, 0.232, 0.225], "steel");
    const gaugeX = x - 0.22;
    d.rod([gaugeX, 1.318, 1.467], [gaugeX, 1.318, 2.965], 0.049, "glass", 10);
    for (const z of [1.467, 2.965]) {
      d.rod([gaugeX, 1.474, z], [gaugeX, 1.312, z], 0.077, "steel", 10);
      sleeve(d, [gaugeX, 1.318, z], Z, 0.078, 0.138, "gold", 10);
    }
    for (const side of sides) {
      const gx = gaugeX + side * 0.067;
      d.rod([gx, 1.294, 1.488], [gx, 1.294, 2.956], 0.013, "steel", 6);
    }
    for (let i = 0; i < 9; i++) {
      d.box([gaugeX + 0.052, 1.283, 1.736 + i * 0.125], [i % 4 === 0 ? 0.065 : 0.041, 0.02, 0.013], "ceramic");
    }
    // Jacket thermocouple and individual junction box.
    d.box([x + 0.224, 1.395, 2.652], [0.238, 0.158, 0.284], "steel", 0.017);
    d.box([x + 0.224, 1.31, 2.672], [0.173, 0.024, 0.128], "dark");
    sleeve(d, [x + 0.187, 1.291, 2.675], Y, 0.028, 0.029, "blue", 8);
    d.hose([[x + 0.224, 1.395, 2.531], [x + 0.224, 1.367, 2.432],
      [x + 0.332, 1.39, 2.331], [x + 0.373, 1.526, 2.241]], 0.023, "rubber");
  }
  flange(d, [2.716, 1.9, 3.7], X, 0.201);
  flange(d, [4.078, 1.9, 3.7], X, 0.201);
  sleeve(d, [5.382, 1.9, 3.7], X, 0.111, 0.193, "steel");
  for (const s of sides) {
    const x = 3.4 + 2.1 * s;
    // End fittings follow the source radiator's 0.18 rad inclination.
    const end = (u: number, v: number): Point => [
      x + u * Math.cos(0.18) + s * v * Math.sin(0.18), 3.756,
      2.15 + v * Math.cos(0.18) - s * u * Math.sin(0.18)
    ];
    for (const v of [-1.012, 1.012]) d.rod(end(-1.217, v), end(1.217, v), 0.054, "steel", 10);
    for (const u of [-1.174, 1.174]) d.rod(end(u, -1.012), end(u, 1.012), 0.059, "steel", 10);
    const outlet = end(-s * 0.813, -1.012);
    d.hose([outlet, offset(outlet, Y, -0.266), [3.4 + s * 1.35, 3.169, 1.24],
      [3.4 + s * 1.35, 2.869, 1.35], [3.4 + s * 1.35, 2.367, 1.35]], 0.067, "foil");
  }
  d.mount("Receiver_SabatierValvePivot");
  handle(d, [5.45, 1.9, 3.7], 0.3, true);
}

export function processHardware(d: DetailKit, id: string): void {
  switch (id) {
    case "mre-reactor": reactor(d); break;
    case "casting-yard": castingYard(d); break;
    case "sublimation-camp": sublimation(d); break;
    case "receiver-plant": receiver(d); break;
    default: return;
  }
  d.mount();
}
