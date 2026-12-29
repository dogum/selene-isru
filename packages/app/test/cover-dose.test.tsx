// @vitest-environment jsdom
import { DEFAULTS } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { ControlGroups } from "../src/components/ControlRail";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";

const show = (params: SimParams): void => act(() => useStore.getState().applyPatch({ ...params }));
const keys = (params: SimParams): string[] =>
  railParamsForGroup(GROUPS.find((group) => group.id === "site-prep")!, params).map((def) => String(def.key));

afterEach(() => {
  cleanup();
  show(DEFAULTS);
});

describe("dose behind the habitat's cover (v0.58)", () => {
  const covered: SimParams = { ...DEFAULTS, tHabitatCoverM: 2.5 };

  it("asks for time outside only once there is a cover to come in to", () => {
    expect(keys(DEFAULTS)).not.toContain("hoursOutsidePerWeek");
    expect(inputActivity(DEFAULTS, "hoursOutsidePerWeek").activity).toBe("no-effect");
    expect(keys(covered)).toContain("hoursOutsidePerWeek");
    expect(inputActivity(covered, "hoursOutsidePerWeek").reason).toMatch(/crew's cosmic ray dose/);
    const link = serializeParams({ ...covered, hoursOutsidePerWeek: 40 });
    expect(parseParams(link)).toMatchObject({ tHabitatCoverM: 2.5, hoursOutsidePerWeek: 40 });
  });

  it("draws the curve and says what the cover does, storms included", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Site preparation$/i }));
    expect(screen.queryByText(/COSMIC RAY DOSE BY COVER/)).toBeNull();
    show(covered);
    expect(screen.getByRole("img", { name: /Cosmic ray dose by cover thickness\. 106\smSv\/yr behind 2\.5\sm, 307\smSv\/yr with none/ })).toBeTruthy();
    const text = document.body.textContent!;
    expect(text).toMatch(/outside 24\sh a week takes 135\smSv\/yr, and reaches NASA's 600 mSv career limit in 4\.5 years/);
    expect(text).toMatch(/October 1989 would give at most 54\smGy-Eq to the marrow inside, against a 30-day limit of 250/);
    show({ ...covered, tHabitatCoverM: 0.1 });
    expect(document.body.textContent).toMatch(/would give 86(\.\d)?\smGy-Eq/);
  });
});
