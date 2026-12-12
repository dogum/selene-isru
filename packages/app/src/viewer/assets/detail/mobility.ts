import type { DetailKit, Finish, Point } from "./kit";

// Dimensions follow the Blender rest poses, before the GLB Y-up conversion.
// These trim pieces are illustrative and do not enter the plant's mass model.
const sides = [-1, 1] as const;
const Y: Point = [0, 1, 0];
const tau = 2 * Math.PI;

function boltCircle(d: DetailKit, center: Point, r: number, side: number, count: number, size: number, finish: Finish) {
  const [x, y, z] = center;
  for (let i = 0; i < count; i++) {
    const a = tau * (i + 0.5) / count;
    const bx = x + r * Math.cos(a);
    const bz = z + r * Math.sin(a);
    d.rod([bx, y - side * size * 0.35, bz], [bx, y + side * size * 0.87, bz], size, finish, 6);
  }
}

/** A stepped outboard motor cover with a recessed rotor and hex fasteners. */
function motorFace(d: DetailKit, x: number, side: number, face: number, z: number) {
  const y = side * face;
  d.rod([x, y - side * 0.035, z], [x, y + side * 0.036, z], 0.172, "dark", 16);
  d.rod([x, y + side * 0.03, z], [x, y + side * 0.058, z], 0.105, "steel", 14);
  d.rod([x, y + side * 0.05, z], [x, y + side * 0.069, z], 0.058, "dark", 10);
  boltCircle(d, [x, y + side * 0.036, z], 0.136, side, 6, 0.018, "foil");
}

function sixWheelDrive(d: DetailKit, hauler: boolean) {
  const pitch = hauler ? 1.55 : 1.35;
  const track = hauler ? 1.18 : 1.15;
  const width = hauler ? 0.4 : 0.38;
  const radius = hauler ? 0.59 : 0.58;
  const z = hauler ? 0.57 : 0.55;
  const face = track + width / 2;
  // The generator batches the tires, hubs, and tread into the fixed frame.
  // The empty Wheel_* anchors are siblings of those batches, not pivot nodes.
  for (const x of [-pitch, 0, pitch]) {
    for (const side of sides) {
      const at = (r: number, a: number, y: number): Point =>
        [x + r * Math.cos(a), side * y, z + r * Math.sin(a)];
      d.ring([x, side * (face + 0.016), z], Y, radius - 0.102, 0.026, "steel", 24);
      d.ring([x, side * (face + 0.019), z], Y, 0.222, 0.022, "dark", 18);
      motorFace(d, x, side, face + 0.02, z);
      for (let i = 0; i < 10; i++) {
        const angle = tau * i / 10;
        // Opposite cants form ten triangular bays over the existing dark web.
        for (const cant of sides) {
          d.rod(at(0.22, angle + 0.06 * cant, face + 0.023),
            at(radius - 0.1, angle + 0.261 * cant, face + 0.015),
            0.018, cant < 0 ? "steel" : "foil", 5);
        }
        const gap = angle + tau / 20;
        d.box(at(radius - 0.008, gap, track), [0.041, width + 0.068, 0.115],
          "steel", 0, [0, -gap, 0]);
        d.rod(at(radius - 0.101, gap, face + 0.026),
          at(radius - 0.101, gap, face + 0.052), 0.016, "dark", 6);
      }
    }
  }
}

/** Camera cluster and servicing hardware on the three different cab shells. */
function cab(d: DetailKit, x: number, halfWidth: number, roof: number, style: "ex" | "px" | "hv") {
  const hv = style === "hv";
  const windowZ = style === "ex" ? 2.12 : style === "px" ? 2.28 : 1.95;
  const front = style === "ex" ? 0.03 : hv ? 2.075 : 0;
  const halfGlass = hv ? 0.65 : 0.58;
  const cameraX = x + 0.274;
  d.box([cameraX, 0, roof + 0.046], [0.395, 0.84, 0.112], "dark", 0.026);
  d.box([cameraX + 0.047, 0, roof + 0.169], [0.269, 0.764, 0.176], "ceramic", 0.035);
  d.box([cameraX + 0.107, 0, roof + 0.267], [0.335, 0.805, 0.031], "steel");
  d.box([front + 0.003, 0, windowZ], [0.036, 0.04, 0.705], "steel");
  for (const side of sides) {
    const lens = (dx: number): Point => [cameraX + dx, side * 0.251, roof + 0.168];
    d.rod(lens(0.161), lens(0.212), 0.077, "dark", 12);
    d.rod(lens(0.207), lens(0.23), 0.057, "steel", 12);
    d.rod(lens(0.225), lens(0.238), 0.047, "glass", 12);
    d.box([front, 0, windowZ + side * 0.345], [0.085, 2 * halfGlass + 0.07, 0.043], "dark");
    d.box([front, side * (halfGlass - 0.01), windowZ], [0.055, 0.045, 0.714], "dark");
    // The source EX has a pre-existing pane on its negative-Y side.
    const hasGlass = style === "ex" && side < 0;
    const y = (offset: number) => side * (halfWidth + offset);
    const windowX = hasGlass ? -0.7 : x;
    const outer = hasGlass ? 0.055 : 0.034;
    d.box([windowX, y(0.009), windowZ], [0.99, 0.048, 0.779], "dark", 0.021);
    if (!hasGlass) d.box([windowX, y(0.032), windowZ], [0.905, 0.029, 0.692], "glass", 0.012);
    d.box([windowX - 0.15, y(outer), windowZ], [0.039, 0.04, 0.717], "steel");
    d.box([windowX, y(outer), windowZ + 0.373], [1.022, 0.095, 0.047], "ceramic");
    // Handrail standoffs extend through the lower cab skin.
    const railZ = windowZ - 0.515;
    for (const dx of [-0.425, 0.425]) {
      d.rod([x + dx, y(-0.024), railZ], [x + dx, y(0.126), railZ], 0.029, "dark", 8);
    }
    d.rod([x - 0.444, y(0.118), railZ], [x + 0.444, y(0.118), railZ], 0.025, "gold", 8);
  }
  if (!hv) {
    const lampX = style === "ex" ? 0.14 : 0.05;
    const lampZ = style === "ex" ? 2.63 : 2.67;
    for (const side of sides) {
      const lampY = side * (style === "ex" ? 0.67 : 0.58);
      // Open bezel preserves the emissive surface of the existing work lamp.
      for (const edge of sides) {
        d.box([lampX - 0.024, lampY + 0.061 * edge, lampZ], [0.113, 0.021, 0.175], "dark");
        d.box([lampX - 0.018, lampY, lampZ + 0.079 * edge], [0.15, 0.15, 0.023], "steel");
      }
    }
  }
  const mx = hv ? 1.2 : -0.8;
  const my = hv ? 0.55 : style === "ex" ? 0.45 : 0.44;
  const head = style === "px" ? 3.68 : 3.58;
  d.rod([mx, my, roof - 0.034], [mx, my, roof + 0.108], 0.143, "steel", 12);
  d.rod([mx, my, roof + 0.097], [mx, my, roof + 0.147], 0.107, "dark", 12);
  if (hv) {
    d.rod([mx, my, 3.326], [mx, my, 3.45], 0.09, "steel", 10);
  } else {
    for (const side of sides) {
      const z = head + side * 0.097;
      d.rod([mx, my, z - 0.021], [mx, my, z + 0.021], 0.259, "dark", 18);
    }
  }
}

/** Each half of a moving knuckle terminates on its own rigid parent. */
function knuckle(d: DetailKit, x: number, z: number, offset: number) {
  d.rod([x, -offset, z], [x, offset, z], 0.101, "steel", 12);
  for (const side of sides) {
    const point = (dy: number): Point => [x, side * (offset + dy), z];
    d.rod(point(-0.073), point(0.016), 0.177, "dark", 14);
    d.rod(point(0.01), point(0.038), 0.122, "steel", 12);
    d.rod(point(0.031), point(0.058), 0.061, "gold", 6);
    boltCircle(d, point(0.038), 0.091, side, 4, 0.014, "dark");
  }
}

function liftArm(d: DetailKit, polar: boolean) {
  const [x, z, y] = polar ? [0.65, 1.8, 0.5] : [0.7, 1.62, 0.42];
  const [ex, ez] = polar ? [2.75, 1.45] : [2.7, 2.05];
  const deck = polar ? 1.51 : 1.35;
  for (const side of sides) {
    d.box([x - 0.069, y * side, (deck + z) / 2], [0.341, 0.244, z - deck + 0.115], "steel", 0.031);
  }
  d.mount(polar ? "PolarExcavator_BoomPivot" : "Excavator_BoomPivot");
  knuckle(d, x, z, y + 0.178);
  knuckle(d, ex, ez, y + 0.174);
  for (const side of sides) {
    const point = (u: number, out: number, rise: number): Point =>
      [x + (ex - x) * u, side * (y + out), z + (ez - z) * u + rise];
    // Two rigidly clipped service lines running from bearing to bearing.
    for (const dz of [0.067, 0.131]) {
      d.hose([point(0.017, 0.141, 0.078), point(0.148, 0.17, dz), point(0.829, 0.17, dz),
        point(0.966, 0.144, 0.084)], 0.019, dz > 0.1 ? "copper" : "rubber");
    }
    for (const u of [0.164, 0.49, 0.817]) {
      d.box(point(u, 0.146, 0.08), [0.071, 0.111, 0.167], "dark", 0, [0, -Math.atan2(ez - z, ex - x), 0]);
      d.rod(point(u, 0.198, 0.08), point(u, 0.221, 0.08), 0.022, "steel", 6);
    }
  }
  if (polar) {
    // A braced bridge links the two outboard gear drives above the cutting head.
    for (const side of sides) {
      const p: Point = [1.344, side * 0.453, 1.986];
      const q: Point = [2.649, side * 0.453, 1.503];
      const mid: Point = [1.89, side * 0.453, 1.784];
      d.rod([0.659, side * 0.5, 1.81], p, 0.063, "dark", 10);
      d.rod(p, q, 0.046, "foil", 10);
      d.rod(p, mid, 0.088, "steel", 12);
      d.rod([1.84, side * 0.453, 1.802], mid, 0.109, "dark", 12);
      d.rod([1.344, side * 0.343, 1.986], [1.344, side * 0.549, 1.986], 0.096, "dark", 12);
      d.rod([1.344, side * 0.541, 1.986], [1.344, side * 0.578, 1.986], 0.052, "gold", 6);
    }
    d.rod([1.344, -0.424, 1.986], [1.344, 0.424, 1.986], 0.067, "steel", 10);
    return;
  }
  // The source ram runs from (0.95, 0, 1.88) to (2.20, 0, 1.42).
  const ram = (u: number): Point => [0.95 + 1.25 * u, 0, 1.88 - 0.46 * u];
  d.rod(ram(0.08), ram(0.58), 0.132, "dark", 12);
  d.rod(ram(0.55), ram(0.604), 0.151, "steel", 12);
  d.rod([0.95, -y, 1.88], [0.95, y, 1.88], 0.112, "steel", 10);
  for (const side of sides) {
    d.rod(ram(1), [2.315, y * side, 1.964], 0.072, "steel", 9);
  }
}

function bucket(d: DetailKit) {
  d.mount("Excavator_BucketPivot");
  d.box([4.138, 0, 0.406], [0.189, 1.56, 0.056], "steel", 0, [0, -0.18, 0]);
  for (const y of [-0.45, 0, 0.45]) {
    d.box([3.785, y, 0.347], [0.627, 0.074, 0.042], "steel", 0.012, [0, -0.18, 0]);
    d.box([3.491, y, 0.537], [0.049, 0.074, 0.446], "steel", 0.012);
  }
  for (const y of [-0.62, -0.2, 0.2, 0.62]) {
    d.box([4.143, y, 0.416], [0.27, 0.183, 0.072], "dark", 0, [0, -0.18, 0]);
    d.rod([4.116, y, 0.433], [4.116, y, 0.484], 0.034, "steel", 6);
  }
  for (const side of sides) {
    const y = side * 0.38;
    d.rod([3.507, y, 0.718], [3.507, side * 0.796, 0.718], 0.081, "dark", 10);
    d.rod([3.507, side * 0.763, 0.718], [3.507, side * 0.829, 0.718], 0.055, "steel", 8);
    d.box([3.834, side * 0.775, 0.727], [0.797, 0.04, 0.062], "steel");
    for (const x of [3.565, 3.818, 4.066]) {
      d.rod([x, side * 0.765, 0.405], [x, side * 0.798, 0.405], 0.026, "dark", 6);
    }
    d.rod([3.502, side * 0.786, 0.433], [4.086, side * 0.786, 0.722], 0.031, "dark", 8);
    d.box([3.826, side * 0.778, 0.323], [0.805, 0.062, 0.081], "steel", 0.014);
    // Rod, gland and barrel along each dipper. Both ends ride the same pivot.
    const shaft = (u: number): Point => [2.678 + u * 0.796, side * 0.543, 1.967 - u * 1.242];
    d.rod(shaft(0.531), shaft(1), 0.042, "foil", 10);
    d.rod(shaft(0), shaft(0.565), 0.075, "dark", 12);
    d.rod(shaft(0.547), shaft(0.601), 0.084, "steel", 10);
    d.hose([shaft(0.135), [2.865, side * 0.666, 1.741], [3.008, side * 0.681, 1.473],
      [3.076, side * 0.635, 1.323], shaft(0.532)], 0.019, "copper");
    d.rod(shaft(0.927), [3.495, y, 0.784], 0.054, "steel", 8);
  }
}

function quarryRover(d: DetailKit) {
  d.mount("Excavator");
  sixWheelDrive(d, false);
  cab(d, -0.72, 0.79, 2.675, "ex");
  rearPack(d, false);
  liftArm(d, false);
  bucket(d);
}

/** Instrument housing at the back of either excavator, with a folded-fin cooler. */
function rearPack(d: DetailKit, polar: boolean) {
  const rear = polar ? -1.425 : -1.395;
  const z = polar ? 2.15 : 1.97;
  d.box([rear - 0.118, 0, z], [0.292, 1.264, 0.763], "ceramic", 0.044);
  d.box([rear - 0.267, 0, z], [0.042, 0.906, 0.624], "dark", 0.014);
  for (let i = 0; i < 11; i++) {
    d.box([rear - 0.3, 0, z - 0.26 + 0.052 * i], [0.046, 0.824, 0.023],
      "steel", 0, [0, 0.41, 0]);
  }
  for (const side of sides) {
    d.rod([rear - 0.154, side * 0.649, z - 0.298], [rear - 0.154, side * 0.649, z + 0.298],
      0.082, "steel", 12);
    for (const dz of [-0.202, 0.202]) {
      d.rod([rear - 0.154, side * 0.649, z + dz - 0.024],
        [rear - 0.154, side * 0.649, z + dz + 0.024], 0.095, "dark", 10);
    }
    d.hose([[rear - 0.154, side * 0.649, z + 0.29],
      [rear - 0.14, side * 0.646, z + 0.47], [rear + 0.041, side * 0.532, z + 0.471],
      [rear + 0.207, side * 0.491, z + 0.455]], 0.033, "copper");
    for (let i = 0; i < 3; i++) {
      const h = z + (i - 1) * 0.185;
      d.rod([rear - 0.246, side * 0.531, h], [rear - 0.287, side * 0.531, h], 0.022, "dark", 6);
    }
  }
}

function crawler(d: DetailKit) {
  // Track pads wrap a continuous backing shoe. Only the outboard half of
  // the return run is exposed beside the chassis fairing.
  for (const side of sides) {
    const y = (r: number) => side * r;
    d.box([0, y(1.392), 1.007], [2.78, 0.33, 0.147], "rubber", 0.037);
    for (let i = 0; i < 13; i++) {
      const x = -1.332 + i * 0.222;
      d.box([x, y(1.411), 1.09], [0.189, 0.353, 0.077], "steel");
      d.box([x, y(1.413), 1.132], [0.048, 0.337, 0.025], "dark");
      d.rod([x, y(1.536), 1.089], [x, y(1.616), 1.089], 0.027, "dark", 6);
      const shoeX = -1.42 + i * 0.237;
      d.rod([shoeX, y(1.578), 0.38], [shoeX, y(1.612), 0.38], 0.03, "dark", 6);
    }
    for (const end of sides) {
      const x = end * 1.365;
      d.rod([x, y(0.992), 0.73], [x, y(1.507), 0.73], 0.352, "rubber", 18);
      for (let i = -3; i <= 3; i++) {
        const a = i * Math.PI / 7;
        const cx = x + end * 0.357 * Math.cos(a);
        const cz = 0.73 + 0.357 * Math.sin(a);
        d.box([cx, y(1.265), cz], [0.076, 0.652, 0.137], "steel", 0, [0, -end * a, 0]);
        d.rod([cx, y(1.58), cz], [cx, y(1.614), cz], 0.025, "dark", 6);
      }
    }
    for (const x of [-1.15, 0, 1.15]) {
      d.rod([x, y(1.548), 0.7], [x, y(1.571), 0.7], 0.302, "dark", 18);
      d.ring([x, y(1.57), 0.7], Y, 0.278, 0.021, "steel", 18);
      motorFace(d, x, side, 1.57, 0.7);
      for (let i = 0; i < 8; i++) {
        const a = tau * i / 8;
        d.box([x + 0.217 * Math.cos(a), y(1.584), 0.7 + 0.217 * Math.sin(a)],
          [0.107, 0.035, 0.029], "steel", 0, [0, -a, 0]);
      }
    }
    for (const x of [-0.575, 0.575]) {
      d.box([x, y(1.537), 0.71], [0.316, 0.052, 0.332], "dark", 0.02);
      for (const dz of [-0.113, 0, 0.113]) {
        d.box([x, y(1.569), 0.71 + dz], [0.206, 0.027, 0.047], "steel");
      }
    }
  }
}

function iceMill(d: DetailKit) {
  // The outboard yoke is fixed to the parent. The end bells and helically
  // staggered picks turn with the drum at the existing transverse pivot.
  for (const side of sides) {
    const y = 1.395 * side;
    d.rod([2.75, 0.564 * side, 1.45], [2.75, y, 1.45], 0.087, "steel", 10);
    d.rod([2.75, y, 1.45], [3.65, y, 0.72], 0.119, "dark", 10);
    d.rod([2.75, y - 0.11 * side, 1.45], [2.75, y + 0.126 * side, 1.45], 0.154, "steel", 12);
    d.rod([3.65, 1.216 * side, 0.72], [3.65, 1.536 * side, 0.72], 0.179, "steel", 14);
    d.rod([3.65, 1.517 * side, 0.72], [3.65, 1.57 * side, 0.72], 0.119, "dark", 12);
    boltCircle(d, [3.65, 1.57 * side, 0.72], 0.079, side, 5, 0.013, "foil");
    d.hose([[2.75, 0.73 * side, 1.468], [2.792, 0.889 * side, 1.585],
      [2.807, 1.354 * side, 1.573], [3.126, 1.439 * side, 1.302],
      [3.593, 1.439 * side, 0.896], [3.63, 1.439 * side, 0.799]], 0.024, "gold");
  }
  d.mount("PolarExcavator_AugerPivot");
  for (const side of sides) {
    d.rod([3.65, 1.155 * side, 0.72], [3.65, 1.227 * side, 0.72], 0.529, "dark", 24);
    d.ring([3.65, 1.23 * side, 0.72], Y, 0.486, 0.029, "steel", 24);
    d.rod([3.65, 1.213 * side, 0.72], [3.65, 1.269 * side, 0.72], 0.233, "gold", 16);
    boltCircle(d, [3.65, 1.269 * side, 0.72], 0.205, side, 8, 0.016, "dark");
    for (let i = 0; i < 10; i++) {
      const a = tau * i / 10;
      d.box([3.65 + 0.35 * Math.cos(a), 1.235 * side, 0.72 + 0.35 * Math.sin(a)],
        [0.251, 0.043, 0.043], "steel", 0, [0, -a, 0]);
      // Three carbide cutters per row on each side, offset toward the center.
      for (let j = 0; j < 3; j++) {
        const angle = a + 0.237 + 0.067 * j;
        const site = (r: number): Point =>
          [3.65 + r * Math.cos(angle), side * (0.186 + 0.38 * j), 0.72 + r * Math.sin(angle)];
        d.box(site(0.639), [0.082, 0.121, 0.071], "dark", 0, [0, -angle, 0]);
        d.box(site(0.695), [0.063, 0.093, 0.038], "steel", 0, [0, -angle + 0.22, 0]);
      }
    }
  }
}

function polarMiner(d: DetailKit) {
  d.mount("PolarExcavator");
  crawler(d);
  cab(d, -0.75, 0.79, 2.855, "px");
  rearPack(d, true);
  liftArm(d, true);
  iceMill(d);
}

function oreSkip(d: DetailKit) {
  d.mount("Hauler_BedPivot");
  for (const side of sides) {
    const y = (r: number) => side * r;
    // Upper return flange and lower rub rail sit on the tilted side skin.
    d.box([-0.756, y(0.942), 2.178], [2.72, 0.158, 0.081], "dark", 0.024);
    d.box([-0.719, y(1.021), 1.464], [2.618, 0.097, 0.094], "steel", 0.021);
    for (const x of [-1.94, -1.52, -1.07, -0.62, -0.17, 0.276]) {
      d.box([x, y(1.017), 1.8], [0.094, 0.051, 0.65], "ceramic", 0, [0, -0.08, 0]);
      for (const dz of [-0.257, 0.257]) {
        const px = x - 0.08 * dz;
        d.rod([px, y(1.031), 1.8 + dz], [px, y(1.064), 1.8 + dz], 0.024, "dark", 6);
      }
    }
    for (const x of [-1.738, -1.302, -0.851, -0.406, 0.052]) {
      d.box([x, y(1.006), 1.8], [0.252, 0.027, 0.385], "steel", 0.011);
      for (const z of [1.74, 1.86]) d.box([x, y(1.025), z], [0.194, 0.022, 0.04], "dark");
    }
    for (const x of [-1.861, -1.147, -0.333, 0.437]) {
      d.box([x, y(1.035), 2.18], [0.181, 0.042, 0.046], "gold");
    }
    // Pin plates span the lower rail to the existing tip axis, entirely on the skip.
    d.box([-0.65, y(1.03), 1.347], [0.33, 0.105, 0.248], "dark", 0.03);
    d.rod([-0.65, y(0.995), 1.25], [-0.65, y(1.128), 1.25], 0.144, "steel", 16);
    d.rod([-0.65, y(1.122), 1.25], [-0.65, y(1.16), 1.25], 0.067, "dark", 10);
    boltCircle(d, [-0.65, y(1.128), 1.25], 0.108, side, 6, 0.017, "dark");
    d.box([-2.14, y(0.758), 1.82], [0.085, 0.136, 0.739], "steel", 0.022);
    for (const dz of [-0.28, 0.28]) {
      d.rod([-2.164, y(0.758), 1.82 + dz], [-2.206, y(0.758), 1.82 + dz], 0.041, "dark", 6);
    }
    d.rod([-2.152, y(0.758), 2.1], [-2.152, 0, 1.61], 0.037, "steel", 8);
  }
  for (let i = -4; i <= 4; i++) {
    d.box([-0.723, i * 0.179, 1.525], [2.39, 0.043, 0.026], "steel");
  }
}

function truck(d: DetailKit) {
  d.mount("Hauler");
  sixWheelDrive(d, true);
  cab(d, 1.35, 0.875, 2.475, "hv");
  // Sealed nose cassette, cooling vanes and two recessed tow sockets.
  d.box([2.05, 0, 1.405], [0.128, 1.29, 0.308], "dark", 0.029);
  for (let i = -2; i <= 2; i++) {
    d.box([2.12, 0, 1.405 + 0.048 * i], [0.037, 0.952, 0.018], "steel", 0, [0, 0.26, 0]);
  }
  d.box([2.208, 0, 0.983], [0.162, 1.936, 0.223], "ceramic", 0.056);
  for (const side of sides) {
    const y = side * 0.711;
    d.box([2.252, y, 1.009], [0.119, 0.315, 0.134], "dark", 0.019);
    for (const offset of [-0.074, 0.074]) {
      d.rod([2.301, y + offset, 1.009], [2.338, y + offset, 1.009], 0.055, "steel", 12);
      d.rod([2.334, y + offset, 1.009], [2.345, y + offset, 1.009], 0.039, "blue", 12);
    }
    d.box([2.266, side * 0.433, 0.899], [0.095, 0.149, 0.078], "dark");
    d.ring([2.339, side * 0.433, 0.877], Y, 0.077, 0.022, "gold", 12);
    d.box([-2.193, y, 0.951], [0.095, 0.362, 0.152], "dark", 0.024);
    d.box([-2.245, y, 0.951], [0.031, 0.276, 0.084], "red", 0.009);
  }
  // Slatted heat rejector on the cab roof, clear of the antenna footing.
  d.box([1.045, -0.138, 2.499], [0.461, 0.95, 0.075], "dark", 0.018);
  for (let i = 0; i < 12; i++) {
    d.box([1.045, -0.55 + i * 0.075, 2.544], [0.384, 0.038, 0.041], "steel");
  }
  d.hose([[1.263, -0.5, 2.502], [1.36, -0.5, 2.541], [1.408, -0.344, 2.562],
    [1.48, -0.3, 2.55]], 0.022, "copper");
  d.rod([-0.65, -1.02, 1.25], [-0.65, 1.02, 1.25], 0.081, "steel", 12);
  for (const side of sides) {
    d.box([-0.65, side * 0.888, 1.178], [0.304, 0.136, 0.236], "dark", 0.024);
    for (const offset of [-0.099, 0.099]) {
      d.rod([-0.65 + offset, side * 0.888, 1.267], [-0.65 + offset, side * 0.888, 1.311], 0.024, "steel", 6);
    }
  }
  oreSkip(d);
}

export function mobility(d: DetailKit, id: string): void {
  switch (id) {
    case "excavator":
      quarryRover(d);
      break;
    case "hauler":
      truck(d);
      break;
    case "polar-excavator":
      polarMiner(d);
      break;
    default:
      return;
  }
  d.mount();
}
