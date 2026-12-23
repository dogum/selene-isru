import type { DetailKit, Point } from "./kit";
import { controls, flange, handle, polar, sides, sleeve, tau, X, Y, Z } from "./process";

/** Bolt heads on a plate facing the service side. */
function bolts(d: DetailKit, at: Point, halfWidth: number, halfHeight: number, r = 0.032): void {
  for (const i of sides) for (const j of sides) {
    sleeve(d, [at[0] + i * halfWidth, at[1], at[2] + j * halfHeight], Y, r, 0.04, "steel", 6);
  }
}

/** Cooling fins, a terminal box, and feet for a motor lying along X or Y. */
function motor(d: DetailKit, [x, y, z]: Point, along: "x" | "y", scale: number, foot: number): void {
  const axis = along === "x" ? X : Y;
  for (let i = -2; i <= 2; i++) {
    const shift = i * 0.075 * scale;
    d.ring(along === "x" ? [x + shift, y, z] : [x, y + shift, z], axis, 0.205 * scale, 0.016, "dark", 16);
  }
  d.box([x, y, z + 0.24 * scale], [0.17 * scale, 0.17 * scale, 0.12 * scale], "dark", 0.012);
  if (foot > 0) d.box([x, y, z - 0.2 * scale - foot / 2], [0.3 * scale, 0.3 * scale, foot], "steel", 0.01);
}

function beneficiation(d: DetailKit): void {
  d.mount("IlmeniteBeneficiation");
  // Wear plates and a level probe on the receiving hopper.
  for (const s of sides) {
    d.box([-3.95 + s * 1.18, -3.35, 1.84], [0.09, 1.98, 0.13], "steel", 0.01);
    for (const y of [-4.05, -3.35, -2.65]) sleeve(d, [-3.95 + s * 1.235, y, 1.84], X, 0.032, 0.03, "dark", 6);
  }
  d.rod([-2.98, -2.5, 1.8], [-2.98, -2.5, 2.42], 0.028, "steel", 8);
  d.ball([-2.98, -2.5, 2.46], [0.07, 0.07, 0.09], "red");
  // Belt: a walkway handline and pull cord up the service side.
  const at = (u: number, y: number, lift: number): Point => [-3.95 + 6.1 * u, y, 0.72 + 5.28 * u + lift];
  for (let i = 2; i < 12; i++) {
    const u = i / 12;
    d.rod(at(u, -3.82, -0.06), at(u, -3.82, 0.62), 0.018, "steel", 6);
    d.box(at(u, -3.79, -0.05), [0.09, 0.09, 0.12], "gold");
  }
  d.rod(at(2 / 12, -3.82, 0.62), at(11 / 12, -3.82, 0.62), 0.02, "gold", 6);
  d.rod(at(2 / 12, -3.82, 0.3), at(11 / 12, -3.82, 0.3), 0.009, "red", 5);
  motor(d, [2.2, -3.97, 6.02], "y", 1.1, 0);
  // Screens: isolator caps and a dust skirt at the discharge.
  for (const x of [1.7, 3.8]) for (const y of [-2.4, -0.7]) {
    d.box([x, y, 4.53], [0.26, 0.26, 0.05], "steel", 0.01);
    sleeve(d, [x, y, 4.9], Z, 0.12, 0.05, "rubber");
  }
  // Drum housing, splitter handles, and the concentrate and tailings joints.
  for (const s of sides) {
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8;
      sleeve(d, [2.75 + s * 1.215, -1.55 + 0.4 * Math.cos(a), 2.62 + 0.4 * Math.sin(a)], X, 0.03, 0.03, "steel", 6);
    }
  }
  motor(d, [4.37, -1.55, 2.62], "x", 1.1, 0);
  handle(d, [2.35, -2.42, 1.62], 0.15);
  handle(d, [3.15, -2.42, 1.62], 0.15);
  // Concentrate bin: manway, level gauge and slide gate.
  sleeve(d, [3.9, 1.24, 3.3], Y, 0.3, 0.09, "steel", 18);
  for (let i = 0; i < 8; i++) {
    const [x, , ] = polar(3.9, 0, 0, 0.25, i * tau / 8);
    sleeve(d, [x, 1.185, 3.3 + 0.25 * Math.sin(i * tau / 8)], Y, 0.026, 0.03, "dark", 6);
  }
  d.box([4.44, 1.42, 3.05], [0.07, 0.07, 1.5], "glass", 0.01);
  for (const z of [2.3, 3.8]) d.box([4.44, 1.45, z], [0.13, 0.13, 0.08], "steel", 0.01);
  d.box([3.9, 2.2, 1.02], [0.72, 0.66, 0.1], "steel", 0.012);
  // Lamps under the roof and a cable drop to the panel, which faces away from the haul road.
  for (const x of [1.55, 3.95]) d.box([x, -2.95, 6.9], [0.3, 0.12, 0.09], "ceramic", 0.012);
  d.hose([[1.32, 0, 4.2], [0.6, 1.4, 3.1], [-0.2, 3, 2.2], [-0.4, 3.7, 1.75]], 0.034, "rubber");

  d.mount("ILM_ScreenDeck");
  motor(d, [2.75, -1.5, 5.72], "x", 1.15, 0);
  for (const s of sides) {
    for (const y of [-2.2, -1.5, -0.8]) sleeve(d, [2.75 + s * 1.235, y, 5.44 + (y + 1.5) * 0.2], X, 0.036, 0.035, "steel", 6);
  }

  d.mount("ILM_SeparatorDrum");
  for (const s of sides) {
    d.ring([2.75 + s * 0.97, -1.55, 2.62], X, 0.6, 0.03, "steel", 26);
    for (let i = 0; i < 5; i++) {
      const a = i * tau / 5;
      d.rod([2.75 + s * 1.005, -1.55, 2.62], [2.75 + s * 1.005, -1.55 + 0.56 * Math.cos(a), 2.62 + 0.56 * Math.sin(a)], 0.032, "steel", 6);
    }
  }

  d.mount("ILM_MillRoot");
  motor(d, [-3.1, 0.62, 0.9], "x", 1.5, 0.2);
  d.box([-2.72, 0.72, 1.12], [0.12, 0.5, 0.5], "gold", 0.02);
  for (const s of sides) for (const y of [1.45, 2.35]) {
    sleeve(d, [-2 + s * 1.5, y, 0.385], Z, 0.05, 0.09, "steel", 6);
  }
  for (const x of [-4.68, -3.92]) for (const z of [1.55, 2.55]) sleeve(d, [x, 1.37, z], Y, 0.04, 0.05, "dark", 6);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6;
    d.rod([-4.3, 1.2, 2.1], [-4.3 + 0.48 * Math.cos(a), 1.2, 2.1 + 0.48 * Math.sin(a)], 0.034, "steel", 6);
  }

  d.mount("ILM_MillShell");
  for (const s of sides) {
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12;
      sleeve(d, [-2 + s * 1.16, 1.9 + 0.8 * Math.cos(a), 1.85 + 0.8 * Math.sin(a)], X, 0.045, 0.05, "steel", 6);
    }
  }
}

function reduction(d: DetailKit): void {
  d.mount("IlmeniteReduction");
  // Joints on the off-gas main, wet gas line and feed leg.
  flange(d, [-0.35, 0.35 + 0.29, 7.95], [0.95, 0.31, 0], 0.31, 8);
  flange(d, [0.6, 1.55, 7.2], Z, 0.31, 8);
  flange(d, [2.1, 1.75, 5.2], Z, 0.25);
  flange(d, [2.1, 1.75, 3.72], Z, 0.25);
  sleeve(d, [0.95, 1.55, 5.3], Z, 0.57, 0.07, "steel", 24);
  sleeve(d, [0.95, 1.55, 6.55], Z, 0.57, 0.07, "steel", 24);
  // Thermocouple wells up the bed, wired to the panel.
  for (const z of [2.2, 2.95, 3.8, 4.55, 5.4, 6.15]) {
    sleeve(d, [-0.31, 0.12, z], X, 0.045, 0.2, "ceramic", 8);
    d.ball([-0.18, 0.12, z], [0.07, 0.07, 0.07], "gold");
  }
  d.hose([[-0.18, 0.12, 6.1], [-0.1, 0.3, 4.2], [-0.02, 1.2, 2.2], [0.45, 2.8, 1.75]], 0.03, "rubber");
  // Sampling and isolation valves on the service side.
  handle(d, [-0.35, -2.16, 2.55], 0.17);
  handle(d, [0.55, -2.68, 1.9], 0.16);
  handle(d, [1.35, -0.92, 0.86], 0.14);
  // Gas heater: strapped shell and power leads.
  for (const z of [1.0, 1.4, 2.05]) d.ring([-0.35, -1.75, z], Z, 0.35, 0.022, "steel", 20);
  d.hose([[-0.02, -1.9, 1.9], [0.25, -1.85, 1.2], [0.2, -1.6, 0.5]], 0.035, "copper");
  // Condenser heads, sight glass and condensate trap.
  for (const x of [1.77, 4.23]) for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    sleeve(d, [x, 1.75 + 0.5 * Math.cos(a), 3.05 + 0.5 * Math.sin(a)], X, 0.032, 0.06, "dark", 6);
  }
  d.box([1.35, -0.83, 1.35], [0.09, 0.05, 0.72], "glass", 0.01);
  for (const z of [0.95, 1.75]) d.box([1.35, -0.83, z], [0.16, 0.08, 0.07], "steel", 0.01);
  // Radiator tube headers.
  for (const x of [2, 3.75]) for (const z of [1.99, 4.41]) d.rod([x - 0.8, 3.24, z], [x + 0.8, 3.24, z], 0.045, "steel", 8);
  // Electrolyzer busbars down the aisle between the two rows.
  for (const s of sides) d.box([3.3, -1.975 + s * 0.06, 0.62], [3.1, 0.05, 0.14], "copper", 0.008);
  for (const x of [1.85, 3.3, 4.75]) d.box([x, -1.975, 0.55], [0.12, 0.26, 0.1], "ceramic", 0.01);
  flange(d, [4.95, 1.6, 2.3], Y, 0.17);
  // Blower mounts, elevator inspection doors, skip lifting lugs.
  motor(d, [-0.2, -2.5, 0.98], "x", 1.3, 0.12);
  for (const z of [2.35, 5.35]) {
    d.box([-4, 1.175, z], [0.5, 0.04, 0.62], "steel", 0.012);
    bolts(d, [-4, 1.15, z], 0.2, 0.25, 0.026);
  }
  motor(d, [-3.9, 0.88, 8.65], "y", 1.15, 0);
  for (const i of sides) for (const j of sides) {
    d.ring([-3.75 + i * 0.78, -2.75 + j * 0.62, 1.2], Y, 0.08, 0.022, "steel", 12);
  }
  controls(d, 0.55, 2.865, 1.36);

  for (let i = 0; i < 6; i++) {
    const x = 2.15 + (i % 3) * 1.12;
    const y = i < 3 ? -1.45 : -2.5;
    d.mount(`ILM_Stack_0${i + 1}`);
    for (const sx of sides) for (const sy of sides) sleeve(d, [x + sx * 0.37, y + sy * 0.3, 1.83], Z, 0.05, 0.07, "dark", 6);
    d.box([x - 0.12, y - 0.38, 1.72], [0.34, 0.03, 0.09], "ceramic", 0.008);
    d.rod([x + 0.3, y - 0.4, 0.56], [x + 0.3, y - 0.4, 1.7], 0.026, "copper", 6);
  }

  d.mount("ILM_GaugeNeedle");
  sleeve(d, [-2.5, -2.235, 4.15], Y, 0.045, 0.05, "dark", 10);
}

/** Service fittings for the two halves of the ilmenite plant. */
export function ilmenitePlant(d: DetailKit, id: string): void {
  if (id === "ilmenite-beneficiation") beneficiation(d);
  else reduction(d);
  d.mount();
}
