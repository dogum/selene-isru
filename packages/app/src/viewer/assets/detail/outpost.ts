import type { DetailKit, Finish, Point } from "./kit";

// Coordinates match the unposed, Z-up Blender assemblies. In particular, a
// section/tank's children must disappear with its independently controlled root.
const sides = [-1, 1] as const;
const tau = Math.PI * 2;
const suffix = (n: number) => String(n).padStart(2, "0");

function radial(a: number, radius: number, z: number, tangent = 0): Point {
  return [radius * Math.cos(a) - tangent * Math.sin(a), radius * Math.sin(a) + tangent * Math.cos(a), z];
}

function upright(d: DetailKit, x: number, y: number, z: number, h: number, r: number, mat: Finish, n = 12) {
  d.rod([x, y, z], [x, y, z + h], r, mat, n);
}

function handwheel(d: DetailKit, x: number, y: number, z: number, r: number) {
  d.rod([x, y + 0.19, z], [x, y - 0.045, z], r * 0.32, "steel", 8);
  d.ring([x, y, z], [0, 1, 0], r, 0.025, "red", 20);
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3;
    d.rod([x, y, z], [x + Math.sin(a) * r, y, z + Math.cos(a) * r], 0.015, "steel", 6);
  }
}

function airlock(d: DetailKit, polar: boolean) {
  const z = polar ? 1.68 : 1.65;
  const y = polar ? -4.31 : -4.26;
  // Door dogs bridge the orange seal, with the pivots seated back on the neck.
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8;
    const x = Math.cos(a), h = Math.sin(a);
    d.rod([x * 0.89, y + 0.2, z + h * 0.89], [x * 0.89, y - 0.13, z + h * 0.89], 0.07, "steel", 10);
    d.box([x * 0.76, y - 0.105, z + h * 0.76], [0.36, 0.065, 0.095], "dark", 0, [0, -a, 0]);
    d.rod([x * 0.89, y - 0.12, z + h * 0.89], [x * 0.89, y - 0.16, z + h * 0.89], 0.046, "gold", 6);
    d.rod([x * 0.62, y + 0.02, z + h * 0.62], [x * 0.62, y - 0.09, z + h * 0.62], 0.042, "steel", 8);
  }
  d.rod([0, y + 0.04, z + 0.28], [0, y - 0.045, z + 0.28], 0.23, "steel", 24);
  d.rod([0, y - 0.04, z + 0.28], [0, y - 0.063, z + 0.28], 0.18, "glass", 24);
  d.ring([0, y - 0.055, z + 0.28], [0, 1, 0], 0.18, 0.015, "rubber", 24);
  handwheel(d, 0, y - 0.17, z - 0.21, 0.245);
  for (const s of sides) {
    const h = z + 0.19 * s;
    d.box([-0.81, y + 0.02, h], [0.42, 0.22, 0.105], "steel", 0.018);
    upright(d, -0.85, y - 0.078, h - 0.11, 0.22, 0.075, "gold");
    d.rod([0.51, y + 0.015, h], [0.51, y - 0.16, h], 0.03, "steel", 8);
  }
  upright(d, 0.51, y - 0.16, z - 0.20, 0.4, 0.031, "gold", 8);
  d.box([0, y + 0.18, z + 1.02], [0.8, 0.56, 0.18], "dark", 0.04);
  d.box([0, y - 0.107, z + 1.02], [0.69, 0.045, 0.091], "glass", 0.014);
  for (let i = -2; i <= 2; i++) {
    d.box([0.14 * i, y - 0.134, z + 1.02], [0.098, 0.015, 0.058], "ceramic");
  }
  const count = polar ? 3 : 4, start = polar ? -4.08 : -4.3, pitch = polar ? 0.2 : 0.28;
  const end = start - (count - 1) * pitch;
  const half = polar ? 0.565 : 0.615;
  for (let i = 0; i < count; i++) {
    const step = start - pitch * i;
    d.box([0, step - pitch * 0.42, 0.875 - i * 0.16], [half * 1.9, 0.045, 0.024], "gold");
    for (let j = -4; j <= 4; j++) {
      d.box([j * 0.11, step + 0.015, 0.875 - i * 0.16], [0.04, pitch * 0.67, 0.018], "rubber");
    }
  }
  for (const s of sides) {
    const x = half * s, bottom = 0.83 - (count - 1) * 0.16;
    d.box([x, end, 0], [0.24, 0.21, 0.09], "dark");
    upright(d, x, end, 0.02, bottom - 0.05, 0.052, "steel");
    d.rod([x, start + 0.16, 0.89], [x, end - 0.08, bottom - 0.09], 0.071, "dark", 8);
    d.rod([x, end, bottom - 0.03], [x * 1.2, end, bottom + 0.89], 0.041, "steel", 10);
    d.rod([x * 1.2, end, bottom + 0.89], [s, y + 0.24, z + 0.01], 0.044, "gold", 10);
    d.box([s * 0.962, y + 0.24, z], [0.18, 0.18, 0.22], "dark", 0.022);
  }
}

function habitat(d: DetailKit, polar: boolean) {
  airlock(d, polar);
  const deck = polar ? 0.41 : 0.49;
  const z = polar ? 2.8 : 2.75, end = polar ? 4.28 : 4.1;
  const windowZ = polar ? 3 : 3.05;
  for (const x of polar ? [-2.2, 0, 2.2] : [-2.15, 0, 2.15]) {
    for (const s of sides) {
      d.box([x + s * 0.366, -2.435, windowZ], [0.05, 0.16, 0.47], "steel", 0.012);
      d.box([x, -2.44, windowZ + s * 0.239], [0.78, 0.17, 0.045], "steel", 0.01);
      for (const t of sides) {
        const px = x + s * 0.366, h = windowZ + t * 0.18;
        d.rod([px, -2.5, h], [px, -2.53, h], 0.021, "dark", 6);
      }
    }
    d.box([x, -2.45, windowZ + 0.294], [0.86, 0.33, 0.052], "ceramic", 0.014, [0.16, 0, 0]);
  }
  // Rear thermal lines are held clear of the existing pressure-shell hoops.
  for (const s of sides) {
    const h = z + s * 0.14;
    d.hose([[-4.48, 1.8, h], [-4.36, 2.25, h], [-3.76, 2.65, h], [-2.92, 2.7, h],
      [2.94, 2.7, h], [3.66, 2.42, h], [end, 1.65, h], [end - 0.22, 1.36, h]], 0.052, s === 1 ? "copper" : "steel");
    for (const t of sides) {
      d.box([2.7 * s, 2.65 * t, deck + 0.055], [0.36, 0.36, 0.135], "dark", 0.028);
      d.rod([2.7 * s, 2.65 * t, deck], [2.7 * s, 2.62 * t, 0.94], 0.103, "steel", 10);
    }
  }
  for (const x of [-2.7, -1.35, 0, 1.35, 2.7]) {
    d.box([x, 2.56, z], [0.091, 0.38, 0.42], "dark");
    d.box([x, 2.755, z], [0.103, 0.04, 0.47], "steel");
  }
  // Double bulkhead feedthrough, exposed conduits and a deck-mounted service cart.
  d.rod([end - 0.12, 0, z], [end + 0.09, 0, z], 0.74, "steel", 36);
  d.rod([end + 0.073, 0, z], [end + 0.105, 0, z], 0.575, "dark", 36);
  d.ring([end + 0.082, 0, z], [1, 0, 0], 0.745, 0.031, "rubber", 36);
  for (let i = 0; i < 14; i++) {
    const a = i * tau / 14, y = Math.cos(a) * 0.655, h = z + Math.sin(a) * 0.655;
    d.rod([end + 0.08, y, h], [end + 0.131, y, h], 0.034, "gold", 6);
  }
  const rack = end + 0.40;
  d.box([rack, -1.45, deck + 0.605], [0.8, 1.36, 1.22], "ceramic", 0.065);
  d.box([rack + 0.404, -1.45, deck + 0.59], [0.04, 1.1, 0.94], "dark", 0.013);
  for (let i = 0; i < 7; i++) {
    d.box([rack + 0.45, -1.45, deck + 0.26 + 0.074 * i], [0.076, 0.81, 0.026], "steel", 0, [0, 0.33, 0]);
  }
  for (const s of sides) {
    const y = s * 0.255;
    d.rod([end + 0.08, y, z], [end + 0.245, y, z], 0.165, "steel", 16);
    d.rod([end + 0.21, y, z], [end + 0.315, y, z], 0.117, "gold", 8);
    const x = rack + 0.18 * s, inlet = -1.45 + s * 0.29;
    d.hose([[end + 0.27, y, z], [x + 0.18, y, z], [x + 0.27, y - 0.15, z - 0.15],
      [x + 0.25, y - 0.61, z - 0.41], [x, inlet, deck + 1.69], [x, inlet, deck + 1.31]], 0.071, s === 1 ? "blue" : "rubber");
    upright(d, x, inlet, deck + 1.18, 0.24, 0.126, "steel", 10);
    d.box([rack + 0.435, -1.45 + 0.24 * s, deck + 0.9], [0.032, 0.32, 0.091], s === 1 ? "blue" : "gold");
  }
  const sy = polar ? 0.18 : 0.2, top = polar ? 5.41 : 5.36;
  for (let i = 0; i < 6; i++) {
    d.mount((polar ? "PolarHabitat_Shield_" : "Habitat_Shield_") + suffix(i + 1));
    const x = (i - 2.5) * (polar ? 1.12 : 1.1);
    for (const s of sides) {
      const u = x + s * 0.32;
      d.box([u, sy, top + 0.009], [0.076, 4.23, 0.033], "dark");
      for (const t of sides) {
        const y = sy + t * 1.76;
        d.box([u, y, top + 0.032], [0.14, 0.21, 0.06], "steel");
        d.box([u, y, top + 0.063], [0.078, 0.105, 0.022], "dark");
        d.rod([u, sy + t * 2.09, top - 0.002], [u, sy + t * 2.235, top - 0.16], 0.039, "dark", 6);
      }
    }
  }
  d.mount();
}

// A passive, ungraduated pressure witness faces the outside of each row. Keep
// it separate from the animated inventory gauge on the side of the vessel.
function pressureDial(d: DetailKit, x: number, y: number, z: number, sign: number) {
  const at = (depth: number, dx = 0, dz = 0): Point => [x + dx, y + depth * sign, z + dz];
  d.rod(at(-0.079), at(0.109), 0.093, "steel", 8);
  d.rod(at(0.084), at(0.175), 0.196, "dark", 20);
  d.rod(at(0.16), at(0.185), 0.157, "ceramic", 20);
  for (let i = -3; i <= 3; i++) {
    const a = i * Math.PI / 4;
    d.box(at(0.189, Math.sin(a) * 0.127, Math.cos(a) * 0.127), [0.019, 0.013, 0.042],
      i === -3 ? "red" : "dark", 0, [0, a, 0]);
  }
  d.rod(at(0.198, -0.073, 0.08), at(0.198, 0.022, -0.024), 0.011, "red", 6);
  d.rod(at(0.177), at(0.221), 0.025, "steel", 8);
}

function cryogenicFarm(d: DetailKit, polar: boolean) {
  const deck = polar ? 0.41 : 0.45, header = polar ? 0.90 : 0.88;
  const length = polar ? 5.7 : 5.6;
  const radius = polar ? 0.94 : 1.02, top = polar ? 3.75 : 3.7;
  const xs = polar ? [-4.8, -1.6, 1.6, 4.8] : [-4.6, -1.55, 1.55, 4.6];
  for (const s of sides) {
    const y = 0.55 * s;
    for (const t of sides) {
      const x = length * t;
      d.rod([x - t * 0.13, y, header], [x + t * 0.015, y, header], 0.218, "steel", 16);
      d.rod([x, y, header], [x + t * 0.064, y, header], 0.15, "dark", 12);
      for (let i = 0; i < 6; i++) {
        const a = tau * i / 6, v = y + Math.cos(a) * 0.183, z = header + Math.sin(a) * 0.183;
        d.rod([x, v, z], [x + t * 0.045, v, z], 0.021, "gold", 6);
      }
      for (const u of [3.12, length - 0.38]) {
        d.box([u * t, y, (header + deck) / 2], [0.19, 0.31, header - deck + 0.015], "dark");
        d.rod([u * t - 0.07, y, header], [u * t + 0.07, y, header], 0.167, "steel", 12);
      }
    }
  }
  d.box([0, 0, deck + 0.08], [2.33, 1.49, 0.18], "dark", 0.031);
  const controlZ = polar ? 2.03 : 1.975;
  for (const t of sides) {
    const x = t * 0.55;
    d.rod([x, 0, controlZ - 0.08], [x, 0, controlZ + 0.11], 0.21, "steel", 12);
    upright(d, x, 0, controlZ + 0.07, 0.28, 0.117, "dark", 10);
    handwheel(d, x, -0.218, controlZ + 0.265, 0.198);
    d.hose([[x, 0, controlZ + 0.2], [t * 1.02, 0, controlZ + 0.2], [t * 1.28, 0.18 * t, controlZ - 0.03],
      [t * 1.29, 0.55 * t, header + 0.47], [t * 1.29, 0.55 * t, header]], 0.056, "copper");
  }

  for (let i = 0; i < 8; i++) {
    d.mount((polar ? "PolarCryo_Tank_" : "Cryo_Tank_") + suffix(i + 1));
    const sign = i < 4 ? -1 : 1;
    const x = xs[i % 4]!, y = sign * (polar ? 2.1 : 2.25);
    const collar = polar ? 0.5 : 0.62;
    for (const s of sides) {
      for (const t of sides) {
        d.box([x + s * collar, y + t * collar, deck + 0.036], [0.26, 0.26, 0.096], "dark");
      }
    }
    // Short cylindrical bands sit proud of the faceted insulated vessel.
    for (const z of polar ? [1.19, 2.93] : [1.147, 2.928]) {
      upright(d, x, y, z, 0.061, radius + 0.022, "steel", 32);
      d.box([x, y + sign * radius, z + 0.031], [0.23, 0.095, 0.128], "dark");
      d.box([x, y + sign * (radius + 0.051), z + 0.031], [0.125, 0.024, 0.079], "steel");
    }
    pressureDial(d, x, y + sign * radius, polar ? 2.55 : 2.05, sign);
    // Separate the gauge graduations from the vertically scaled level mesh.
    d.box([x + radius + 0.044, y + 0.036, 2.03], [0.175, 0.14, 1.59], "dark");
    for (let j = 0; j <= 10; j++) {
      d.box([x + radius + 0.136, y + 0.039, 1.365 + j * 0.135], [0.022, j % 5 ? 0.06 : 0.117, 0.021], "steel");
    }
    upright(d, x, y, top - 0.038, 0.081, 0.251, "steel", 16);
    upright(d, x, y, top + 0.041, 0.065, 0.188, "dark", 8);
    const wheel = polar ? 4.12 : 3.98;
    upright(d, x, y, wheel - 0.119, 0.18, 0.067, "steel", 8);

    // Vapor take-off, riser clamps and shut-off valve on each branch.
    const rail = x - radius - 0.163;
    const inlet = x - 0.48;
    upright(d, inlet, y, top - 0.16, 0.206, 0.104, "steel", 10);
    d.hose([[inlet, y, top], [inlet, y, top + 0.13], [inlet - 0.12, y, top + 0.21],
      [rail + 0.14, y, top + 0.21], [rail, y, top + 0.06], [rail, y, 1.18],
      [rail + 0.17, y - 0.13 * sign, header], [x - 0.39, 0.862 * sign, header], [x, 0.862 * sign, header]],
      0.045, "copper");
    for (const z of [1.31, 2.79]) {
      d.box([rail + 0.089, y, z], [0.23, 0.083, 0.075], "dark");
      upright(d, rail, y, z - 0.058, 0.116, 0.069, "steel", 8);
    }
    upright(d, rail, y, 1.813, 0.242, 0.088, "dark", 8);
    d.box([rail - 0.08, y, 1.971], [0.29, 0.08, 0.066], "steel");
    upright(d, x, 0.862 * sign, header, 0.232, 0.116, "steel", 8);
    upright(d, x, 0.862 * sign, header + 0.21, 0.095, 0.082, "dark", 6);
  }
  d.mount();
}

function landingSystem(d: DetailKit) {
  // Apron index marks and protected beacon sockets stay behind at lift-off.
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    const [x, y] = radial(a, 4.75, 0);
    upright(d, x, y, 0.248, 0.08, 0.216, "dark");
    upright(d, x, y, 0.31, 0.103, 0.131, "steel");
    upright(d, x, y, 0.564, 0.038, 0.1, "dark");
    for (const t of sides) {
      d.box(radial(a, 4.76, 0.265, t * 0.53), [0.104, 0.62, 0.018], "ceramic", 0, [0, 0, a]);
    }
    d.box(radial(a, 4.22, 0.266), [0.48, 0.128, 0.021], "gold", 0, [0, 0, a]);
  }

  d.mount("Landing_Lander");
  upright(d, 0, 0, 1.061, 0.069, 2.161, "steel", 40);
  upright(d, 0, 0, 1.84, 0.059, 2.164, "gold", 40);
  upright(d, 0, 0, 4.096, 0.06, 1.366, "steel", 36);
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * tau / 4;
    const leg = (u: number) => radial(a, 1.65 + 1.65 * u, 1.35 - 1.05 * u);
    const ankle = radial(a, 3.1, 0.42);
    // Mirror the Blender brace, sleeve the main oleo, and pin both at the foot.
    d.rod(radial(a - 0.3, 1.9, 1.9), ankle, 0.06, "steel", 10);
    d.rod(leg(0.32), leg(0.66), 0.16, "foil", 12);
    d.rod(leg(0.65), leg(0.71), 0.183, "dark", 12);
    d.rod(leg(0.72), leg(0.89), 0.14, "steel", 12);
    d.rod(radial(a, 3.12, 0.42, -0.18), radial(a, 3.12, 0.42, 0.18), 0.116, "gold", 10);
    const [x, y] = leg(1);
    upright(d, x, y, 0.349, 0.078, 0.225, "dark", 16);
    for (const t of sides) {
      const b = a + 0.3 * t;
      d.rod(radial(b, 2.043, 1.732), radial(b, 2.266, 1.732), 0.124, "dark", 10);
      d.rod(radial(b, 2.215, 1.732), radial(b, 2.297, 1.732), 0.066, "gold", 6);
      d.box(radial(a, 2.134, 1.469, t * 0.28), [0.123, 0.46, 0.48], "foil", 0.031, [0, 0, a]);
      d.box(radial(a, 2.197, 1.482, t * 0.28), [0.053, 0.055, 0.475], "steel", 0, [0, 0, a]);
    }
    // Match the outside taper of the open nozzle without capping its bore.
    d.ring(radial(i * tau / 4, 1.15, 0.512), [0, 0, 1], 0.322, 0.02, "dark", 18);
    d.ring(radial(i * tau / 4, 1.15, 0.811), [0, 0, 1], 0.254, 0.024, "steel", 16);
  }
  // Opposed observation ports, payload tank collars and paired flex couplers.
  for (const t of sides) {
    const x = 1.55 * t;
    upright(d, x, 0, 2.264, 0.063, 0.737, "steel", 26);
    upright(d, x, 0, 2.773, 0.042, 0.646, "gold", 26);
    for (const s of sides) {
      d.rod([x, s * 0.58, 2.731], [x, s * 0.755, 2.731], 0.103, "steel", 10);
      d.hose([[x, s * 0.7, 2.731], [x, s * 0.913, 2.731], [1.472 * t, 1.078 * s, 2.602],
        [1.303 * t, 1.177 * s, 2.341], [1.303 * t, 1.177 * s, 2.098]], 0.054, "rubber");
      upright(d, 1.303 * t, 1.177 * s, 2.041, 0.168, 0.105, "steel", 8);
    }
    const z = 3.56;
    d.rod([0, t * 1.21, z], [0, t * 1.408, z], 0.444, "dark", 24);
    d.rod([0, t * 1.395, z], [0, t * 1.426, z], 0.334, "glass", 24);
    d.ring([0, t * 1.41, z], [0, 1, 0], 0.338, 0.024, "steel", 24);
    for (let i = 0; i < 10; i++) {
      const a = tau * i / 10, u = 0.395 * Math.sin(a), h = z + 0.395 * Math.cos(a);
      d.rod([u, t * 1.396, h], [u, t * 1.434, h], 0.024, "steel", 6);
    }
  }
  d.box([0.65, -1.16, 3.8], [0.307, 0.341, 0.801], "dark", 0.041);
  d.box([0.65, -1.225, 4.219], [0.357, 0.42, 0.074], "ceramic", 0.019);
  for (let i = 0; i < 3; i++) {
    d.ring([0.65, -1.341, 3.55 + i * 0.25], [0, 1, 0], 0.094, 0.018, "steel", 14);
  }
  d.box([1.49, 0, 3.565], [0.087, 0.868, 0.315], "steel", 0.036);
  d.box([1.541, 0, 3.565], [0.039, 0.764, 0.217], "glass", 0.016);
  upright(d, -0.55, 0.25, 4.84, 0.169, 0.171, "dark");
  upright(d, -0.55, 0.25, 5.608, 0.161, 0.099, "gold");
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3;
    d.rod([-0.55 + 0.32 * Math.cos(a), 0.25 + 0.32 * Math.sin(a), 5.947], [-0.55, 0.25, 6.263], 0.014, "steel", 6);
  }
  upright(d, -0.55, 0.25, 6.212, 0.104, 0.062, "dark", 8);

  d.mount("Landing_RampPivot");
  const pitch = 0.58, c = Math.cos(pitch), s = Math.sin(pitch);
  const ramp = (u: number, v: number, w: number): Point => [2.35 + c * u + s * w, v, 2.25 - s * u + c * w];
  for (let i = 0; i < 12; i++) {
    d.box(ramp(i * 0.17 - 0.935, 0, 0.081), [0.055, 0.86, 0.04], "dark", 0, [0, pitch, 0]);
  }
  for (const t of sides) {
    const v = t * 0.475;
    d.box(ramp(0, v, 0.069), [2.08, 0.058, 0.119], "steel", 0.013, [0, pitch, 0]);
    for (const u of [-0.235, 0.366, 0.937]) {
      d.rod(ramp(u, v, 0.092), ramp(u, v, 0.532), 0.029, "steel", 8);
      d.rod(ramp(u, v - 0.051, 0.104), ramp(u, v + 0.051, 0.104), 0.063, "dark", 10);
    }
    d.rod(ramp(-0.242, v, 0.53), ramp(0.954, v, 0.53), 0.036, "gold", 10);
    d.rod(ramp(0.918, v, 0.116), ramp(0.918, v, 0.223), 0.044, "ceramic", 8);
  }
  d.mount();
}

export function outpost(d: DetailKit, id: string) {
  switch (id) {
    case "habitat":
    case "polar-habitat":
      habitat(d, id === "polar-habitat");
      break;
    case "cryogenic-farm":
    case "polar-cryogenic-farm":
      cryogenicFarm(d, id === "polar-cryogenic-farm");
      break;
    case "landing-system":
      landingSystem(d);
      break;
  }
}
