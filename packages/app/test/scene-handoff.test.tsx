// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const viewer = vi.hoisted(() => ({
  setWorkspaceState: vi.fn(), setCustomDesign: vi.fn(), setCustomEditorState: vi.fn(), apply: vi.fn(), applyTime: vi.fn(),
  setLearningState: vi.fn(), setSelectedAsset: vi.fn(), flyTo: vi.fn(), focusAsset: vi.fn(), dispose: vi.fn()
}));
vi.mock("../src/viewer/Viewer", () => ({ Viewer: vi.fn(() => viewer) }));

import { Scene } from "../src/components/Scene";
import { useStore } from "../src/state/store";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("scene hand-off", () => {
  it("answers what was clicked before the 3D scene arrived, once", () => {
    const store = useStore.getState();
    store.flyTo("reactor");
    store.setUi({ selectedAsset: "reactor" });
    render(<Scene />);
    expect(viewer.setSelectedAsset).toHaveBeenCalledWith("reactor");
    expect(viewer.flyTo.mock.calls).toEqual([["reactor"]]);
    expect(viewer.focusAsset).not.toHaveBeenCalled();
    // The model has to be in the viewer before the camera can find anything.
    expect(viewer.apply.mock.invocationCallOrder[0]).toBeLessThan(viewer.flyTo.mock.invocationCallOrder[0]!);

    store.setUi({ dockOpen: true });
    expect(viewer.flyTo).toHaveBeenCalledTimes(1);
    store.pulseAsset("station", "alarm");
    expect(viewer.focusAsset.mock.calls).toEqual([["station", "alarm"]]);
    store.flyTo("reactor");
    expect(viewer.flyTo).toHaveBeenCalledTimes(2);
    expect(viewer.focusAsset).toHaveBeenCalledTimes(1);
  });
});
