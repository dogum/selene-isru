// @vitest-environment jsdom
import {
  SEEDED_SITE_DESIGN_FIXTURES,
  serializeSiteDesign,
  siteConnectionRoutePoints
} from "@selene-isru/engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { linkedCustomCase } from "../src/analysis/caseDiff";
import { ControlGroups } from "../src/components/ControlRail";
import { CustomSiteWorkspace } from "../src/components/site-design/CustomSiteWorkspace";
import { useStore } from "../src/state/store";

describe("custom site workspace", () => {
  beforeEach(() => {
    useStore.getState().resetCustomDesign();
    useStore.getState().setCustomEnvironment("equatorial");
    useStore.getState().enterCustomSite();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useStore.getState().enterAuthoredSite("equatorial");
  });

  it("renders the blank planning state from catalog and validation data", () => {
    render(<CustomSiteWorkspace />);

    expect(screen.getByRole("heading", {
      name: "Build the site from first principles."
    })).toBeTruthy();
    expect(screen.getByText("10 available types")).toBeTruthy();
    expect(screen.getByLabelText("Current site counts").textContent).toContain(
      "4 OPEN PROCESS STEPS"
    );
    expect(screen.getAllByRole("button", { name: "PLACE" })).toHaveLength(10);
    expect(screen.getByText(
      "CLICK PLACE, THEN CHOOSE A VALID FOOTPRINT · ESC CANCELS"
    )).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      "SCREENING ASSUMPTIONS VISIBLE IN INSPECTORS"
    );
    const evaluation = screen.getByLabelText("Custom site evaluation");
    expect(evaluation.textContent).toContain("ACHIEVABLE OUTPUT");
    expect(evaluation.textContent).toContain("BOTTLENECKTOPOLOGY");
  });

  it("seeds an ilmenite plant and gives its rail the ilmenite inputs", () => {
    render(<CustomSiteWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "START FROM ILMENITE REFERENCE" }));
    const { customSite, params, result } = useStore.getState();
    expect(customSite.design.name).toBe("Ilmenite reference copy");
    expect(customSite.evaluation.topologyValid).toBe(true);
    expect(params.equatorialProcess).toBe("ilmenite");
    expect(result.ilmenite).not.toBeNull();
    expect(screen.getByRole("button", { name: "SEED ILMENITE REFERENCE" })).toBeTruthy();
    cleanup();

    // The feedstock is still a choice; the process is what was placed.
    render(<ControlGroups />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "feedstock" } });
    fireEvent.change(screen.getByLabelText("FEEDSTOCK"), { target: { value: "basalt" } });
    expect(useStore.getState().params.ilmFeed).toBe("basalt");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "reactors" } });
    expect(screen.queryByLabelText("OXYGEN PROCESS")).toBeNull();
    expect(document.body.textContent).not.toContain("nReactorsSpare");
  });

  it("plans the Moon Base on a ridge the rail can change", () => {
    render(<CustomSiteWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "START FROM MOON BASE REFERENCE" }));
    const { customSite, params } = useStore.getState();
    expect(customSite.design).toMatchObject({ name: "Moon Base reference copy", environment: "ridge" });
    expect(customSite.evaluation.topologyValid).toBe(true);
    expect(params).toMatchObject({ site: "ridge", ridgeLocation: "connecting-ridge" });
    expect(screen.getByText("MOON BASE SYSTEMS")).toBeTruthy();
    expect(screen.getByText("8 available types")).toBeTruthy();
    expect(screen.queryByText("Ilmenite separation plant")).toBeNull();

    // The inputs share the left panel with the equipment.
    fireEvent.click(screen.getByRole("button", { name: "INPUTS" }));
    expect(screen.queryByText("MOON BASE SYSTEMS")).toBeNull();
    expect(screen.queryByRole("button", { name: /Fly camera/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "SIZE PLANT TO DEMAND" })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "LOCATION" }), { target: { value: "malapert-massif" } });
    expect(useStore.getState().customSite.design.params.ridgeLocation).toBe("malapert-massif");
    expect(useStore.getState().customSite.design.assets).toHaveLength(8);
  });

  it("makes one slider gesture one undo step of the design", () => {
    const { seedCustomDesign } = useStore.getState();
    seedCustomDesign("ridge");
    const steps = (): number => useStore.getState().customSite.history.past.length;
    const target = (): number => useStore.getState().customSite.design.params.targetKgPerDay;
    const before = steps();
    for (const value of [900, 800, 700]) useStore.getState().setParam("targetKgPerDay", value, { coalesce: true });
    expect(steps()).toBe(before + 1);
    useStore.getState().startParamGesture();
    useStore.getState().setParam("targetKgPerDay", 600, { coalesce: true });
    // An edit to the layout ends the gesture.
    useStore.getState().setCustomDesignName("Ridge plan");
    const named = steps();
    useStore.getState().setParam("targetKgPerDay", 500, { coalesce: true });
    expect(steps()).toBe(named + 1);
    useStore.getState().undoCustomEdit();
    expect(target()).toBe(600);
    useStore.getState().setParam("targetKgPerDay", 550, { coalesce: true });
    useStore.getState().undoCustomEdit();
    expect(target()).toBe(600);
  });

  it("plans on a named mare and keeps the rest of the design", () => {
    useStore.getState().seedCustomDesign("equatorial", "ilmenite");
    useStore.getState().setParam("targetKgPerDay", 700);
    render(<ControlGroups />);
    fireEvent.change(screen.getByRole("combobox", { name: "LOCATION" }), { target: { value: "apollo-17" } });
    expect(useStore.getState().workspaceMode).toBe("custom");
    expect(useStore.getState().customSite.design.params).toMatchObject({
      mareLocation: "apollo-17", targetKgPerDay: 700, equatorialProcess: "ilmenite", fIlmenite: 0.134
    });
  });

  it("edits the persisted name and switches the registry environment", () => {
    render(<CustomSiteWorkspace />);

    fireEvent.change(screen.getByLabelText("DESIGN NAME"), {
      target: { value: "Crater rim concept" }
    });
    fireEvent.click(screen.getByRole("button", { name: "POLAR" }));

    expect(useStore.getState().customSite.design.name).toBe("Crater rim concept");
    expect(useStore.getState().customSite.design.environment).toBe("polar");
    expect(screen.getByText("7 available types")).toBeTruthy();
    expect(screen.getByText("Rim power towers")).toBeTruthy();
  });

  it("starts placement and exposes transform actions for a selected asset", () => {
    render(<CustomSiteWorkspace />);
    fireEvent.click(screen.getAllByRole("button", { name: "PLACE" })[0]!);
    expect(useStore.getState().customSite.editor.tool).toBe("place");
    expect(screen.getByRole("button", { name: "CANCEL PLACEMENT" })).toBeTruthy();

    act(() => {
      useStore.getState().placeCustomAsset("equatorial.excavator", -25, -25);
    });
    const asset = useStore.getState().customSite.design.assets[0]!;
    act(() => {
      useStore.getState().selectCustomAsset(asset.id);
    });

    expect(screen.getByLabelText("ASSET NAME")).toBeTruthy();
    expect(screen.getByLabelText("X (M)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "DUPLICATE" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "DISABLE" }));
    expect(useStore.getState().customSite.design.assets[0]?.enabled).toBe(false);
  });

  it("starts a typed route from an asset port and inspects the result", () => {
    render(<CustomSiteWorkspace />);
    act(() => {
      useStore.getState().placeCustomAsset("equatorial.excavator", -40, 0);
      useStore.getState().placeCustomAsset("equatorial.hauler", -20, 0);
    });
    const [excavator, hauler] = useStore.getState().customSite.design.assets;
    act(() => {
      useStore.getState().selectCustomAsset(excavator!.id);
    });

    expect(screen.getByText("TYPED INTERFACES")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CONNECT" }));
    expect(useStore.getState().customSite.editor).toMatchObject({
      tool: "connect",
      connectionSource: {
        assetId: excavator!.id,
        portId: "regolith-out"
      }
    });

    act(() => {
      useStore.getState().completeCustomConnection({
        assetId: hauler!.id,
        portId: "regolith-in"
      });
    });
    expect(screen.getAllByText("MATERIAL ROUTE").length).toBeGreaterThan(0);
    expect(screen.getByText(/m measured length/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "REROUTE" })).toBeTruthy();
    expect(screen.getByLabelText("Route handles").textContent)
      .toContain("editable bends");
    const beforeDesign = useStore.getState().customSite.design;
    const bendCount = siteConnectionRoutePoints(
      beforeDesign,
      beforeDesign.connections[0]!
    ).slice(1, -1).length;
    fireEvent.click(screen.getByRole("button", { name: "ADD BEND" }));
    const afterDesign = useStore.getState().customSite.design;
    expect(siteConnectionRoutePoints(
      afterDesign,
      afterDesign.connections[0]!
    ).slice(1, -1)).toHaveLength(bendCount + 1);

    fireEvent.click(screen.getByRole("button", { name: "DELETE" }));
    expect(useStore.getState().customSite.design.connections).toEqual([]);
  });

  it("edits the installed-unit count for a bank-rated asset", () => {
    act(() => {
      useStore.getState().placeCustomAsset("equatorial.power-hub", -30, -30);
    });
    const power = useStore.getState().customSite.design.assets[0]!;
    act(() => {
      useStore.getState().selectCustomAsset(power.id);
    });
    render(<CustomSiteWorkspace />);

    const quantity = screen.getByLabelText("INSTALLED UNITS");
    fireEvent.change(quantity, { target: { value: "2" } });
    fireEvent.blur(quantity);

    expect(
      useStore.getState().customSite.design.assets[0]?.configuration.unitCount
    ).toBe(2);
    expect(
      useStore.getState().customSite.evaluation.assetEvaluations[0]
        ?.installedCapacity
    ).toBe(2_500_000);
    expect(screen.getByLabelText("Custom site inspector").textContent)
      .toContain("2.5");
  });

  it("previews a design file and changes the project only after acceptance", async () => {
    const { container } = render(<CustomSiteWorkspace />);
    const before = serializeSiteDesign(useStore.getState().customSite.design);
    const input = container.querySelector<HTMLInputElement>(
      'input[type="file"]'
    )!;
    const file = new File(["site"], "polar-site.json", {
      type: "application/json"
    });
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve(JSON.stringify(
        SEEDED_SITE_DESIGN_FIXTURES.polar
      ))
    });

    fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByLabelText("Custom design import preview"))
      .toBeTruthy();
    expect(serializeSiteDesign(useStore.getState().customSite.design))
      .toBe(before);

    fireEvent.click(screen.getByRole("button", { name: "ACCEPT DESIGN" }));
    await waitFor(() => {
      expect(useStore.getState().customSite.design.environment).toBe("polar");
    });
  });

  it("starts from an editable authored reference layout", () => {
    render(<CustomSiteWorkspace />);

    fireEvent.click(screen.getByRole("button", {
      name: "START FROM EQUATORIAL REFERENCE"
    }));

    expect(useStore.getState().customSite.design.name).toBe(
      "Equatorial reference copy"
    );
    expect(useStore.getState().customSite.design.assets.length)
      .toBeGreaterThan(5);
    expect(screen.getByLabelText("Site planner tools").textContent)
      .toContain("EXTENT");
  });

  it("multi-selects equipment and exposes group layout tools", () => {
    act(() => {
      useStore.getState().importCustomDesign(
        SEEDED_SITE_DESIGN_FIXTURES.equatorial
      );
      const [first, second] =
        useStore.getState().customSite.design.assets;
      useStore.getState().selectCustomAsset(first!.id);
      useStore.getState().selectCustomAsset(second!.id, true);
    });
    render(<CustomSiteWorkspace />);
    const beforeX = useStore.getState().customSite.design.assets[0]!
      .transform.xM;

    expect(screen.getByText("2 ASSETS SELECTED")).toBeTruthy();
    expect(screen.getByText("GROUP FOOTPRINT")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "X+ →" }));

    expect(useStore.getState().customSite.design.assets[0]?.transform.xM)
      .toBe(beforeX + 5);
  });

  it("renders mobile as review-only with precision controls locked", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
      matches: true,
      media: "(max-width: 1099px)",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }));
    act(() => {
      useStore.getState().importCustomDesign(
        SEEDED_SITE_DESIGN_FIXTURES.polar
      );
      useStore.getState().selectCustomAsset(
        useStore.getState().customSite.design.assets[0]!.id
      );
    });

    render(<CustomSiteWorkspace />);

    expect(screen.getByRole("note").textContent).toContain("MOBILE REVIEW");
    expect(screen.getByLabelText("X (M)").hasAttribute("readonly")).toBe(true);
    expect(screen.getByRole("button", { name: "DUPLICATE" }))
      .toHaveProperty("disabled", true);
  });

  it("keeps mobile review selection keyboard accessible", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
      matches: true,
      media: "(max-width: 1099px)",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }));
    act(() => {
      useStore.getState().importCustomDesign(
        SEEDED_SITE_DESIGN_FIXTURES.polar
      );
      useStore.getState().selectCustomAsset(null);
    });
    render(<CustomSiteWorkspace />);
    const first = useStore.getState().customSite.design.assets[0]!;

    fireEvent.click(screen.getByRole("button", {
      name: new RegExp(`Select ${first.name}`)
    }));

    expect(useStore.getState().customSite.editor.selectedAssetId).toBe(
      first.id
    );
    expect(screen.getByLabelText("Custom site inspector").textContent)
      .toContain(first.name);
  });

  it("makes Explore selection-only and cancels active authoring tools", () => {
    render(<CustomSiteWorkspace />);
    fireEvent.click(screen.getAllByRole("button", { name: "PLACE" })[0]!);
    expect(useStore.getState().customSite.editor.tool).toBe("place");

    act(() => {
      useStore.getState().setCustomViewMode("explore");
    });

    expect(useStore.getState().customSite.editor.tool).toBe("select");
    expect(screen.getAllByRole("button", { name: "PLANNER ONLY" }))
      .toHaveLength(10);
  });
});

describe("updating a saved design from the workspace", () => {
  const clearLibrary = (): void => {
    for (const item of useStore.getState().scenarioLibrary) {
      useStore.getState().deleteScenario(item.id);
    }
  };
  beforeEach(() => {
    clearLibrary();
    useStore.getState().resetCustomDesign();
    useStore.getState().setCustomEnvironment("equatorial");
    useStore.getState().enterCustomSite();
  });
  afterEach(() => {
    cleanup();
    clearLibrary();
    useStore.getState().enterAuthoredSite("equatorial");
  });

  it("updates the case it was saved as, in place, after a confirming click", () => {
    useStore.getState().setCustomDesignName("Trench layout");
    render(<CustomSiteWorkspace />);
    expect(screen.queryByRole("button", { name: /UPDATE “/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "SAVE TO STUDY" }));
    const saved = useStore.getState().scenarioLibrary.find((item) => item.name === "Trench layout")!;
    expect((screen.getByRole("button", { name: "SAVED AS “Trench layout”" }) as HTMLButtonElement).disabled).toBe(true);

    act(() => {
      useStore.getState().placeCustomAsset("equatorial.excavator", -60, -40);
      // placing selects the asset; the project actions return when nothing is selected
      useStore.getState().selectCustomAsset(null);
    });
    const update = screen.getByRole("button", { name: "UPDATE “Trench layout”" });
    fireEvent.click(update);
    expect(useStore.getState().scenarioLibrary.find((item) => item.id === saved.id)!.design!.assets).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "CONFIRM UPDATE" }));
    const updated = useStore.getState().scenarioLibrary.find((item) => item.id === saved.id)!;
    expect(updated.design!.assets.map((asset) => asset.kind)).toEqual(["equatorial.excavator"]);
    expect(useStore.getState().scenarioLibrary).toHaveLength(1);
    expect(screen.getByRole("button", { name: "SAVED AS “Trench layout”" })).toBeTruthy();
  });

  it("links a case loaded from the library, forgets it for a new design, and undo brings it back", () => {
    const linked = () => {
      const state = useStore.getState();
      return linkedCustomCase(state.scenarioLibrary, state.customSite.sourceScenarioId, state.customSite.design)?.id ?? null;
    };
    useStore.getState().setCustomDesignName("Loaded layout");
    useStore.getState().saveCurrentScenario();
    const saved = useStore.getState().scenarioLibrary.find((item) => item.name === "Loaded layout")!;
    expect(linked()).toBe(saved.id);
    useStore.getState().resetCustomDesign();
    expect(linked()).toBeNull();
    // undoing the reset restores the design and, with it, the link
    useStore.getState().undoCustomEdit();
    expect(linked()).toBe(saved.id);
    useStore.getState().seedCustomDesign("equatorial");
    expect(linked()).toBeNull();
    useStore.getState().undoCustomEdit();
    expect(linked()).toBe(saved.id);

    useStore.getState().resetCustomDesign();
    useStore.getState().enterAuthoredSite("equatorial");
    useStore.getState().loadScenario(saved.id);
    expect(useStore.getState().workspaceMode).toBe("custom");
    expect(linked()).toBe(saved.id);
    // a copy of the case is a different design, and the link prefers the case opened
    useStore.getState().duplicateScenario(saved.id);
    expect(linked()).toBe(saved.id);
    useStore.getState().deleteScenario(saved.id);
    expect(linked()).toBeNull();
  });
});
