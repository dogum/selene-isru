import type { DetailKit, Finish, Point } from "./kit";

// Rest poses in generator coordinates (m, Z up). All new geometry is cosmetic.
const signs = [-1, 1] as const;
const tau = Math.PI * 2;
const up: Point = [0, 0, 1];

function spindle(d: DetailKit, x: number, y: number, bottom: number, top: number,
  radius: number, finish: Finish, sides = 10) {
  d.rod([x, y, bottom], [x, y, top], radius, finish, sides);
}

// Blender applies the panel's X, Y and Z rotations in that order. Use the
// same frame for the cell contacts, edge clips and the ends of the spars.
function panelFrame([cx, cy, cz]: Point, [roll, tilt, yaw]: Point) {
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  return (x: number, y: number, z: number): Point => {
    const v = cr * y - sr * z;
    const w = sr * y + cr * z;
    const u = ct * x + st * w;
    return [cx + ca * u - sa * v, cy + sa * u + ca * v, cz - st * x + ct * w];
  };
}

function collector(d: DetailKit, center: Point, rotation: Point, petal: boolean) {
  const p = panelFrame(center, rotation);
  const trim = (x: number, y: number, z: number, size: Point, finish: Finish) =>
    d.box(p(x, y, z), size, finish, 0, rotation);
  // The GLB already has nine cell columns. Complete the strings across them,
  // leaving the original active surface free to dim during the lunar night.
  const face = petal ? 0.05 : 0.045;
  const edge = petal ? 0.725 : 0.61;
  const root = petal ? -1.44 : -0.95;
  const tip = petal ? 1.85 : 0.95;
  const mid = (root + tip) / 2;
  const span = tip - root;
  for (const s of signs) {
    for (const fraction of [0.2, 0.6]) {
      trim(mid, s * edge * fraction, face + 0.006, [span, 0.014, 0.015], "steel");
    }
    trim(mid, s * (edge - 0.065), face + 0.009, [span, 0.033, 0.02], "gold");
    trim(mid, s * edge, -0.008, [span + 0.085, 0.046, 0.12], "steel");
    for (const x of [root + 0.09, mid, tip - 0.09]) {
      trim(x, s * (edge - 0.035), face + 0.012, [0.103, 0.113, 0.039], "dark");
    }
  }
  for (const x of [root, tip]) {
    trim(x, 0, face + 0.008, [0.029, 2 * edge - 0.1, 0.02], "gold");
  }
  trim(tip + 0.04, 0, -0.003, [0.05, 2 * edge, 0.126], "steel");
  // Split terminal cassette with a strain relief on each return.
  trim(root, 0, face + 0.018, [0.135, 0.38, 0.07], "dark");
  for (const s of signs) {
    trim(root, s * 0.096, face + 0.057, [0.085, 0.102, 0.02], "gold");
  }
  return p;
}

function hubSolar(d: DetailKit) {
  let i = 0;
  for (const y of [-3.8, -0.4]) {
    for (const x of [-5.8, -3.45, -1.15, 1.15, 3.45, 5.8]) {
      const key = String(++i).padStart(2, "0");
      d.mount(`Power_SolarRack_${key}`);
      spindle(d, x, y, 0.46, 0.53, 0.29, "dark", 8);
      spindle(d, x, y, 0.51, 0.72, 0.15, "steel", 8);
      d.rod([x, y - 0.34, 1.3], [x, y + 0.34, 1.3], 0.116, "dark", 12);

      d.mount(`Power_SolarTracker_${key}`);
      const p = collector(d, [x, y, 1.85], [0, -0.38, 0], false);
      for (const s of signs) {
        const axle: Point = [x, y + s * 0.24, 1.3];
        d.rod([x, y + s * 0.18, 1.3], [x, y + s * 0.29, 1.3], 0.146, "gold", 10);
        for (const end of [-0.55, 0.7]) {
          d.rod(axle, p(end, s * 0.41, -0.046), 0.044, "steel", 6);
        }
        d.rod(p(-0.65, s * 0.41, -0.073), p(0.78, s * 0.41, -0.073), 0.042, "dark", 6);
        // Slack stays on the moving side and terminates on the bearing axis.
        d.hose([p(-0.94, s * 0.096, -0.04), p(-0.78, s * 0.16, -0.26),
          p(-0.32, s * 0.21, -0.47), axle], 0.022, s < 0 ? "copper" : "dark");
      }
    }
  }
}

// Capture the ends of the original braces at each level, including the upper
// bays where the leg taper is steeper than the bracing taper.
function towerTruss(d: DetailKit, x: number, y: number) {
  for (const i of signs) {
    for (const j of signs) {
      const a = x + 0.7 * i, b = y + 0.7 * j;
      d.box([a, b, 0.35], [0.54, 0.54, 0.12], "dark");
      spindle(d, a, b, 0.38, 0.64, 0.215, "steel", 8);
      spindle(d, a, b, 0.61, 0.69, 0.224, "gold", 8);
      for (const u of signs) {
        for (const v of signs) {
          spindle(d, a + 0.205 * u, b + 0.205 * v, 0.401, 0.47, 0.043, "steel", 6);
        }
      }
    }
  }
  for (let level = 1; level <= 6; level++) {
    const z = 2 * level;
    const r = 0.78 - 0.05 * level;
    for (const side of signs) {
      for (const h of [z - 0.8, z + 0.8]) {
        d.box([x, y + side * r, h], [2 * r + 0.1, 0.105, 0.123], "dark");
        d.box([x + side * r, y, h], [0.105, 2 * r, 0.105], "dark");
        if (level >= 3) {
          const reach = 0.7 - 0.455 * (h - 0.35) / 12.45;
          for (const sign of signs) {
            const half = (r + reach) / 2;
            d.box([x + side * half, y + sign * half, h],
              [(r - reach) * Math.SQRT2 + 0.13, 0.152, 0.15], "steel", 0,
              [0, 0, side * sign * Math.PI / 4]);
          }
        }
      }
      const offset = side * (r - 0.056);
      d.rod([x - r, y + offset, z + 0.8], [x + r, y + offset, z - 0.8], 0.038, "steel", 6);
      d.rod([x + offset, y - r, z + 0.8], [x + offset, y + r, z - 0.8], 0.038, "steel", 6);
      d.box([x, y + side * (r - 0.026), z], [0.19, 0.176, 0.228], "gold");
      d.box([x + side * (r - 0.026), y, z], [0.176, 0.19, 0.228], "gold");
    }
    d.box([x, y, z - 0.8], [0.24, 2 * r, 0.08], "steel");
    d.box([x, y, z - 0.8], [0.51, 0.37, 0.14], "dark");
  }
  // The downcomers terminate in a junction enclosure on the foot slab.
  for (const s of signs) {
    spindle(d, x + s * 0.118, y, 0.8, 12.8, 0.073, s < 0 ? "copper" : "blue", 8);
  }
  d.box([x, y - 0.41, 0.67], [0.81, 1.26, 0.77], "ceramic", 0.049);
  d.box([x, y - 1.052, 0.67], [0.64, 0.066, 0.59], "dark");
  for (let i = 0; i < 5; i++) {
    d.box([x, y - 1.094, 0.487 + i * 0.074], [0.48, 0.064, 0.036], "steel");
  }
  d.box([x - 0.1, y - 1.089, 0.873], [0.27, 0.025, 0.049], "gold");
  spindle(d, x, y, 12.64, 12.86, 0.542, "dark", 16);
  spindle(d, x, y, 12.84, 12.915, 0.584, "steel", 20);
}

function towers(d: DetailKit) {
  for (let i = 1; i <= 3; i++) {
    const x = (i - 2) * 18;
    const y = i === 2 ? 0 : 3.2;
    d.mount(`PolarPower_Tower_0${i}`);
    towerTruss(d, x, y);
    d.mount(`PolarPower_Tracker_0${i}`);
    spindle(d, x, y, 13.23, 14.14, 0.135, "dark", 12);
    for (const z of [13.52, 13.66, 13.8, 13.94]) {
      spindle(d, x, y, z, z + 0.07, 0.232, "ceramic", 12);
    }
    spindle(d, x, y, 14.04, 14.15, 0.192, "gold", 12);
    for (let j = 0; j < 3; j++) {
      const yaw = j * tau / 3;
      const center: Point = [x + 2 * Math.cos(yaw), y + 2 * Math.sin(yaw), 13.55];
      const rotation: Point = [0.08, -0.18, yaw];
      const p = collector(d, center, rotation, true);
      // Lower truss chord, bifurcated at the panel tip. Its inboard hinge
      // connects directly to the turntable, so the whole truss slews together.
      const heel: Point = [x + 0.35 * Math.cos(yaw), y + 0.35 * Math.sin(yaw), 12.995];
      const knee = p(0, 0, -0.43);
      d.rod(heel, knee, 0.075, "dark", 8);
      d.rod(knee, p(0, 0, -0.06), 0.071, "steel", 8);
      d.rod(p(-1.2, -0.62, -0.089), p(-1.2, 0.62, -0.089), 0.093, "dark", 10);
      for (const s of signs) {
        d.rod(knee, p(1.55, s * 0.52, -0.084), 0.05, "steel", 7);
        d.rod(knee, p(-1.2, s * 0.48, -0.089), 0.045, "steel", 7);
        d.rod(p(-1.2, s * 0.47, -0.09), p(1.7, s * 0.47, -0.09), 0.057, "dark", 7);
        d.rod(p(-1.2, s * 0.47, -0.089), p(-1.2, s * 0.56, -0.089), 0.116, "gold", 10);
        d.hose([p(-1.43, s * 0.092, -0.026), p(-1.09, s * 0.159, -0.31), heel],
          0.029, s < 0 ? "copper" : "dark");
        for (const at of [-0.88, -0.32, 0.24, 0.8, 1.36]) {
          d.box(p(at, s * 0.685, 0.059), [0.24, 0.053, 0.042], "steel", 0, rotation);
        }
      }
    }
  }
}

// Raised louvres, deep shadow between blades and two contrasting end plates.
function roof(d: DetailKit, x: number, y: number, z: number, width: number, depth: number) {
  d.box([x, y, z + 0.024], [width, depth, 0.074], "dark");
  for (let i = 0; i < 10; i++) {
    d.box([x + width * (i - 4.5) / 10, y, z + 0.088], [0.043, depth - 0.06, 0.098], "steel");
  }
  for (const s of signs) {
    d.box([x, y + s * depth / 2, z + 0.059], [width + 0.024, 0.062, 0.126], "ceramic");
  }
}

function hubSwitchgear(d: DetailKit) {
  d.mount("PowerHub");
  for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) {
    roof(d, x, 3.8, 2.175, 1.47, 0.93);
    // A lever and copper terminals flank the authored lamp and labels.
    d.box([x + 0.45, 3.073, 1.47], [0.126, 0.066, 0.49], "steel");
    d.box([x + 0.45, 3.022, 1.54], [0.085, 0.11, 0.215], "red");
    for (const z of [1.037, 1.726]) {
      d.box([x - 0.664, 3.098, z], [0.21, 0.137, 0.13], "steel");
      spindle(d, x - 0.679, 3.048, z - 0.116, z + 0.116, 0.052, "dark", 8);
    }
    for (let i = 0; i < 3; i++) {
      d.box([x - 0.45, 3.068, 1.1 + i * 0.14], [0.091, 0.062, 0.061], "gold");
    }
    d.box([x, 2.55, 0.525], [0.51, 0.46, 0.128], "steel");
    d.box([x, 2.55, 0.608], [0.23, 0.27, 0.136], "ceramic");
    d.rod([x - 0.15, 2.55, 0.76], [x + 0.15, 2.55, 0.76], 0.208, "dark", 12);
    d.rod([x, 2.55, 0.76], [x, 3.19, 0.76], 0.085, "copper", 10);
    for (const y of [2.81, 2.915, 3.02, 3.125]) {
      d.rod([x, y - 0.029, 0.76], [x, y + 0.029, 0.76], 0.153, "ceramic", 10);
    }
  }
  for (const side of signs) {
    d.rod([side * 6.88, 2.55, 0.76], [side * 7.132, 2.55, 0.76], 0.205, "steel", 12);
  }
}

// Rear cable tray, expansion loops and bolted gland covers transfer power
// across the stationary deck without attaching cables to the sliding wings.
function stationTray(d: DetailKit) {
  d.box([0, 2.815, 0.459], [9.95, 0.73, 0.12], "dark", 0.026);
  for (const side of signs) {
    const x = 4.779 * side;
    d.box([x, 2.815, 0.628], [0.61, 1.02, 0.459], "ceramic", 0.053);
    d.box([x, 2.815, 0.852], [0.49, 0.89, 0.037], "dark");
    for (let i = -2; i <= 2; i++) {
      d.box([x, 2.815 + i * 0.135, 0.886], [0.384, 0.048, 0.064], "steel");
    }
    for (const row of signs) {
      const y = row * 3.2;
      spindle(d, side * 5.25, y, 0.395, 0.48, 0.229, "dark", 12);
      spindle(d, side * 5.25, y, 0.548, 0.616, 0.096, "steel", 6);
    }
    for (let i = 0; i < 3; i++) {
      const y = 2.595 + 0.22 * i;
      const a = side * (1.44 - i * 0.31);
      const finish = (["blue", "copper", "rubber"] as const)[i];
      d.hose([[a, 1.492, 0.778], [a, y - 0.36, 0.716], [a + side * 0.26, y, 0.608],
        [side * 2.35, y, 0.608], [side * 4.51, y, 0.608]], 0.075, finish);
      d.rod([side * 4.295, y, 0.608], [side * 4.5, y, 0.608], 0.101, "steel", 10);
    }
    for (const at of [2.35, 3.269, 4.071]) {
      d.box([side * at, 2.815, 0.682], [0.122, 0.784, 0.053], "steel");
      for (const s of signs) {
        d.box([side * at, 2.815 + s * 0.345, 0.577], [0.119, 0.082, 0.216], "steel");
      }
    }
  }
}

function stationSwitchgear(d: DetailKit) {
  d.mount("PolarNuclearStation");
  stationTray(d);
  for (const x of [-4.3, -2.7, 2.7, 4.3]) {
    roof(d, x, -2.55, 1.93, 0.9, 0.71);
    d.box([x, -2.55, 0.455], [1.25, 1.09, 0.14], "dark", 0.029);
    d.box([x, -3.05, 0.979], [0.92, 0.081, 0.69], "dark", 0.022);
    for (let i = 0; i < 7; i++) {
      d.box([x, -3.101, 0.737 + i * 0.078], [0.71, 0.103, 0.032], "steel", 0, [-0.32, 0, 0]);
    }
    d.box([x, -3.06, 1.68], [0.83, 0.055, 0.146], "dark");
    d.box([x - 0.154, -3.088, 1.68], [0.39, 0.025, 0.053], "blue");
    d.ring([x, -3.07, 1.45], [0, 1, 0], 0.093, 0.023, "steel", 12);
    for (const s of signs) {
      for (const z of [0.702, 1.258]) {
        d.rod([x + s * 0.407, -3.08, z], [x + s * 0.407, -3.12, z], 0.024, "ceramic", 6);
      }
      // Paired looms disappear through the rear wall and skirt gland.
      const a = x + 0.214 * s;
      const b = Math.sign(x) * 1.33 + 0.14 * s;
      const y = Math.abs(x) > 3 ? -1.36 : -1.72;
      d.rod([a, -2.093, 0.91], [a, -1.93, 0.91], 0.103, "steel", 12);
      d.hose([[a, -1.97, 0.91], [a, y - 0.08, 0.88], [a * 0.9, y, 0.63],
        [b * 1.3, y, 0.634], [b, -1.364, 0.78]], 0.052, s < 0 ? "copper" : "rubber");
    }
  }
}

function vessel(d: DetailKit, polar: boolean) {
  d.mount(polar ? "PolarNuclearStation" : "Power_NuclearRoot");
  const y = polar ? 0 : -0.9;
  const band = polar ? 3 : 3.15;
  const bottom = polar ? 1.39 : 1.53;
  const z = (bottom + band) / 2;
  for (const h of [bottom, 4.176]) {
    d.ring([0, y, h], up, 1.724, 0.073, "steel", 32);
  }
  // A stepped shoulder at the crown and beacon socket.
  spindle(d, 0, y, 4.396, 4.553, 1.735, "dark", 36);
  spindle(d, 0, y, 5.14, 5.227, 0.33, "steel", 16);
  d.ring([0, y, 4.91], up, polar ? 1.354 : 1.34, 0.039, "steel", 32);
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    const rx = Math.cos(a), ry = Math.sin(a);
    const at = (r: number, h: number): Point => [r * rx, y + r * ry, h];
    d.box(at(1.728, (band + 4.18) / 2), [0.083, 0.099, 4.16 - band], "steel", 0, [0, 0, a]);
    d.box(at(1.738, 4.107), [0.12, 0.19, 0.166], "dark", 0, [0, 0, a]);
    if (i !== 4 && i !== 12) {
      d.box(at(1.714, z), [0.098, 0.095, band - bottom], "steel", 0, [0, 0, a]);
    }
    // Alternating gussets and studs around the skirt.
    const top = polar ? 1.135 : 1.26;
    if (i % 2 === 1) {
      d.rod(at(polar ? 2.066 : 1.97, top - 0.07), at(1.729, bottom), 0.077, "dark", 8);
    } else {
      d.rod(at(1.876, top - 0.034), at(1.876, top + 0.074), 0.077, "steel", 6);
    }
  }
  for (const side of signs) {
    const p = (r: number): Point => [0, y + side * r, z];
    d.rod(p(1.599), p(1.82), 0.47, "dark", 20);
    d.rod(p(1.798), p(1.887), 0.363, "steel", 20);
    d.rod(p(1.859), p(1.899), 0.238, "dark", 16);
    d.box([0, y + side * 1.924, z], [0.289, 0.074, 0.069], "gold");
    for (let i = 0; i < 8; i++) {
      const a = tau * i / 8;
      const x = Math.cos(a) * 0.409;
      const h = z + Math.sin(a) * 0.409;
      d.rod([x, y + side * 1.808, h], [x, y + side * 1.856, h], 0.032, "ceramic", 6);
    }
    for (const s of signs) {
      const x = 0.741 * s;
      const py = (r: number) => y + side * r;
      d.hose([[x, py(1.426), band - 0.337], [x, py(1.906), band - 0.367],
        [x, py(1.968), 1.51], [x, py(1.762), 1.083]], 0.079, "copper");
      spindle(d, x, py(1.978), 1.735, 1.88, 0.117, "dark", 8);
    }
  }
}

function radiators(d: DetailKit, polar: boolean) {
  // This entire assembly stretches with the original wing root. Start the
  // through-spar inside the shell even at the maximum deployment scale.
  d.mount(polar ? "PolarNuclear_RadiatorRoot" : "Power_RadiatorRoot");
  const z = polar ? 2.85 : 3.2;
  const halfHeight = polar ? 1.05 : 0.9;
  const width = polar ? 3.25 : 4.15;
  const root = polar ? 1.975 : 2.05;
  for (const side of signs) {
    for (const row of signs) {
      const y = polar ? row * 1.25 : row * 1.05 - 0.9;
      const p = (x: number, h: number): Point => [x * side, y, h];
      const tip = root + width;
      d.rod(p(0.26, z - 0.05), p(root, z - 0.05), 0.153, "steel", 10);
      d.rod(p(1.598, z - 0.05), p(1.837, z - 0.05), 0.218, "dark", 12);
      spindle(d, side * root, y, z - halfHeight, z + halfHeight, 0.119, "steel");
      spindle(d, side * tip, y, z - halfHeight, z + halfHeight, 0.094, "dark");
      for (const s of signs) {
        const h = z + s * (halfHeight - 0.048);
        d.box(p(root + width / 2, h), [width + 0.154, 0.2, 0.103], "dark");
        d.rod(p(1.522, z), p(root, h), 0.059, "steel", 8);
        d.rod([side * root, y + row * 0.114, h],
          [side * tip, y + row * 0.114, h], 0.048, "copper", 8);
        const joint = z + s * halfHeight * 0.745;
        spindle(d, side * root, y, joint - 0.104, joint + 0.104, 0.147, "gold");
        for (let i = 0; i < 4; i++) {
          d.box([side * (root + (i + 0.5) * width / 4), y + row * 0.039, h],
            [0.116, 0.302, 0.166], "steel");
        }
        d.rod(p(tip, h), [side * tip, y + row * 0.196, h], 0.08, "steel", 8);
      }
      d.rod(p(tip - 0.082, z - 0.05), p(tip + 0.153, z - 0.05), 0.152, "steel", 10);
    }
  }
}

export function power(d: DetailKit, id: string) {
  if (id === "polar-power-towers") {
    towers(d);
  } else if (id === "power-hub" || id === "polar-nuclear-station") {
    const polar = id === "polar-nuclear-station";
    if (polar) {
      stationSwitchgear(d);
    } else {
      hubSwitchgear(d);
      hubSolar(d);
    }
    vessel(d, polar);
    radiators(d, polar);
  }
  d.mount();
}
