/**
 * Reading tokens back from the stylesheet only works when a stylesheet is
 * actually there. The fallback ladder -- caller's value, then grey -- is what
 * keeps canvas code drawing in slightly stale colours instead of refusing to
 * draw, so that ladder is what these tests climb.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { isLight, readTokens } from "../ts/readTokens";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readTokens", () => {
  it("returns the last-resort grey with no document to read", () => {
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("getComputedStyle", undefined);

    expect(readTokens({ pink: "--pink" })).toEqual({ pink: "#888888" });
  });

  it("prefers caller fallbacks over the last resort", () => {
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("getComputedStyle", undefined);

    const resolved = readTokens(
      { wall: "--wall", floor: "--floor" },
      { wall: "#45dd8b" },
    );

    expect(resolved).toEqual({ wall: "#45dd8b", floor: "#888888" });
  });

  it("falls back when getComputedStyle answers but says nothing", () => {
    // A style object whose properties resolve empty -- the shape an
    // unhelpful or half-loaded environment returns. Trimming matters: real
    // browsers hand back whitespace-padded strings.
    vi.stubGlobal("getComputedStyle", () => ({
      getPropertyValue: () => "   ",
    }));

    expect(readTokens({ cyan: "--cyan" }, { cyan: "#4fe3d2" })).toEqual({
      cyan: "#4fe3d2",
    });
    expect(readTokens({ cyan: "--cyan" })).toEqual({ cyan: "#888888" });
  });
});

describe("isLight", () => {
  it("calls the light theme light", () => {
    expect(isLight("#f2efe7")).toBe(true);
  });

  it("calls near-black dark", () => {
    expect(isLight("#0c0c12")).toBe(false);
  });
});
