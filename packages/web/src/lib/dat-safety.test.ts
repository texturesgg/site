import { describe, expect, it } from "vitest";
import { summarizePackSafety } from "./dat-safety";

describe("summarizePackSafety", () => {
  it("reports gameplay when any file modifies gameplay and formats reason/path", () => {
    const summary = summarizePackSafety([
      {
        id: "m1",
        fileName: "PlFxNr.dat",
        safetyStatus: "cosmetic",
        safetyReason: null,
        safetyPath: null,
      },
      {
        id: "m2",
        fileName: "PlFxOr.dat",
        safetyStatus: "gameplay",
        safetyReason: "Joint transform differs from vanilla",
        safetyPath: "JObj[12]",
      },
    ]);
    expect(summary).toEqual({
      kind: "gameplay",
      gameplayMods: [
        {
          id: "m2",
          fileName: "PlFxOr.dat",
          detail: "Joint transform differs from vanilla (JObj[12])",
        },
      ],
      cosmeticCount: 1,
      unclassifiedCount: 0,
    });
  });

  it("reports cosmetic only when every file is verified cosmetic", () => {
    expect(
      summarizePackSafety([
        {
          id: "m1",
          fileName: "PlFxNr.dat",
          safetyStatus: "cosmetic",
          safetyReason: null,
          safetyPath: null,
        },
      ]).kind
    ).toBe("cosmetic");

    expect(
      summarizePackSafety([
        {
          id: "m1",
          fileName: "PlFxNr.dat",
          safetyStatus: "cosmetic",
          safetyReason: null,
          safetyPath: null,
        },
        {
          id: "m2",
          fileName: "custom.dat",
          safetyStatus: "unclassified",
          safetyReason: null,
          safetyPath: null,
        },
      ]).kind
    ).toBe("unclassified");
  });

  it("reports none when no files have been classified yet", () => {
    expect(
      summarizePackSafety([
        {
          id: "m1",
          fileName: "PlFxNr.dat",
          safetyStatus: null,
          safetyReason: null,
          safetyPath: null,
        },
      ]).kind
    ).toBe("none");
  });
});
