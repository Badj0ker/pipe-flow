import { describe, expect, it } from "vitest";
import { computeFlow, parseBoard, PRESETS, totalWin, outletStrength } from "@/lib/pipes";

describe("pipe flow rules", () => {
  it("near miss: water reaches column 4 but no outlet, pays nothing", () => {
    const f = computeFlow(PRESETS.near);
    expect(f.cells.size).toBe(4);
    expect(f.networks.every((n) => !n.wins)).toBe(true);
    expect(totalWin(f, 1)).toBe(0);
  });
  it("straight line across pays by cell count", () => {
    const f = computeFlow(PRESETS.small);
    expect(totalWin(f, 1)).toBe(2); // 5 cells × 0.4
  });
  it("whole winning network counts, dead-end branches included, gold doubles", () => {
    const f = computeFlow(PRESETS.big);
    const win = f.networks.find((n) => n.wins)!;
    expect(win.cells.length).toBe(18);
    expect(win.outlets.sort()).toEqual([0, 1, 2]);
    expect(totalWin(f, 1)).toBe(14.4);
  });
  it("more outlets pay no more than the cell count", () => {
    const one = computeFlow(parseBoard(["━━━━━", "┃┃┃┃┃", "┃┃┃┃┃", "┃┃┃┃┃"]));
    expect(totalWin(one, 1)).toBe(2);
  });
  it("water does not cross a top cap", () => {
    const f = computeFlow(parseBoard(["┛┃┃┃┃", "┃┃┃┃┃", "┃┃┃┃┃", "┃┃┃┃┃"]));
    expect(f.cells.size).toBe(1);
  });
  it("outlet effect strength depends on win size", () => {
    expect(outletStrength(2, 1)).toBe("weak");
    expect(outletStrength(14.4, 1)).toBe("strong");
  });
});
