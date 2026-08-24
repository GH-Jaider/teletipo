/**
 * The theme controller's contract, against a real document: which attribute
 * it writes, what it stores, what it refuses, and who it tells.
 *
 * Each test starts from a wiped document and store -- the controller holds no
 * state of its own beyond its listeners, so cleaning the two globals is the
 * whole fixture.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { createTheme } from "../ts/index";

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("createTheme", () => {
  it("persists under the caller's storage key", () => {
    const theme = createTheme({ storageKey: "lab.custom" });
    theme.setTheme("ember");
    expect(localStorage.getItem("lab.custom")).toBe("ember");
    // ...and not under any other key.
    expect(localStorage.getItem("teletipo.theme")).toBeNull();
  });

  it("rejects an id outside THEMES without touching anything", () => {
    const theme = createTheme({ storageKey: "lab.custom" });
    let changes = 0;
    theme.onChange(() => {
      changes += 1;
    });

    theme.setTheme("gruvbox");

    expect(localStorage.getItem("lab.custom")).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(changes).toBe(0);
  });

  it("expresses the default as absence and others as the attribute", () => {
    const theme = createTheme();

    theme.setTheme("matte");
    expect(document.documentElement.dataset.theme).toBe("matte");
    expect(theme.currentTheme()).toBe("matte");

    theme.setTheme("charm");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    // The answer stays well-formed even with nothing written down.
    expect(theme.currentTheme()).toBe("charm");
  });

  it("notifies on change and stops after unsubscribe", () => {
    const theme = createTheme();
    let changes = 0;
    const unsubscribe = theme.onChange(() => {
      changes += 1;
    });

    theme.setTheme("ember");
    expect(changes).toBe(1);

    unsubscribe();
    theme.setTheme("paper");
    expect(changes).toBe(1);
  });

  it("restores a stored id that is still known", () => {
    localStorage.setItem("lab.restore", "paper");
    const theme = createTheme({ storageKey: "lab.restore" });

    theme.restoreTheme();

    expect(document.documentElement.dataset.theme).toBe("paper");
    expect(theme.currentTheme()).toBe("paper");
  });

  it("ignores a stored id that is no longer in THEMES", () => {
    localStorage.setItem("lab.restore", "dracula");
    const theme = createTheme({ storageKey: "lab.restore" });

    theme.restoreTheme();

    // No attribute nothing styles; and the stale value is left alone rather
    // than silently rewritten to something else.
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem("lab.restore")).toBe("dracula");
  });
});
