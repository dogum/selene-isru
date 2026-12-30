// @vitest-environment jsdom
import { DEFAULTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { ControlGroups } from "../src/components/ControlRail";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";
import { makeHaulRoad } from "../src/viewer/dioramas/earthworks";

const show = (params: SimParams): void => act(() => useStore.getState().applyPatch({ ...params }));

afterEach(() => {
  cleanup();
  show(DEFAULTS);
});

describe("haul energy and roads (v0.59)", () => {
  it("round-trips the road through a link and ignores one it does not know", () => {
    const road: SimParams = { ...DEFAULTS, haulRoad: "graded" };
    expect(serializeParams(road)).toBe("haulRoad=graded");
    expect(simulate({ ...DEFAULTS, ...parseParams("haulRoad=graded") })).toEqual(simulate(road));
    expect(parseParams("haulRoad=paved")).toEqual({});
  });

  it("marks haul distance as moving the mining energy", () => {
    expect(inputActivity(DEFAULTS, "haulDistanceM").activity).toBe("drives-results");
  });

  it("says what a road saves and what it lands, before and after it is built", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Site preparation$/i }));
    expect(document.body.textContent).toMatch(/would save the excavators 17\.4\sW of soft ground and bumps, for 3,020\skg of machinery/);
    fireEvent.change(screen.getByLabelText("HAUL ROUTE"), { target: { value: "graded" } });
    expect(useStore.getState().params.haulRoad).toBe("graded");
    expect(document.body.textContent).toMatch(/loop saves the excavators 17\.4\sW/);
  });

  it("lays the road on the ground, facing up, with none of the terrain showing through", () => {
    const ground = (x: number, z: number): number => 0.6 * Math.sin(x * 0.5) + 0.3 * Math.cos(z * 0.7);
    const road = makeHaulRoad([[-10, 0], [-3, 2], [5, 6]], ground);
    const position = road.geometry.attributes.position as THREE.BufferAttribute;
    const normal = road.geometry.attributes.normal as THREE.BufferAttribute;
    const rows = position.count / 9;
    for (let i = 0; i < position.count; i++) {
      expect(Number.isFinite(position.getY(i))).toBe(true);
      expect(normal.getY(i)).toBeGreaterThan(0);
      const row = Math.floor(i / 9), lane = i % 9;
      if (row >= 4 && row < rows - 4 && lane >= 2 && lane <= 6) {
        expect(position.getY(i)).toBeGreaterThan(ground(position.getX(i), position.getZ(i)));
      }
    }
  });
});
