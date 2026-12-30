/**
 * The gestures against a real document: what dress() takes over, that it
 * survives an app rebuilding its own markup, and that it leaves no trace.
 * happy-dom has no layout, so the shapes themselves are tested as strings.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dress } from "../ts/index";
import { bay, hill, wave } from "../ts/gestures";

const PAGE = `
  <nav class="channels"><button aria-selected="true">a</button><button aria-selected="false">b</button></nav>
  <div class="list"><button class="list-row" aria-pressed="true"><span class="list-name">x</span></button></div>
  <div class="control"><input type="range" min="0" max="10" value="5"></div>
  <div class="transport"><button class="primary">run</button></div>`;

let undress = (): void => {};
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 60));

beforeEach(() => {
  document.body.innerHTML = PAGE;
  undress = dress();
});
afterEach(() => undress());

describe("dress", () => {
  it("takes over one host of each kind", () => {
    expect(document.querySelectorAll("[data-dressed]")).toHaveLength(4);
    expect(document.querySelectorAll("svg.gesture")).toHaveLength(4);
  });

  it("keeps its layer when an app rebuilds the list", async () => {
    const list = document.querySelector(".list")!;
    list.replaceChildren(document.createElement("button"));
    await settle();
    expect(list.querySelectorAll("svg.gesture")).toHaveLength(1);
  });

  it("dresses a host that arrives later, and only once", async () => {
    const late = document.createElement("div");
    late.className = "list";
    document.body.append(late);
    await settle();
    expect(late.querySelectorAll("svg.gesture")).toHaveLength(1);
  });

  it("gives every tab a dot, and one bead", async () => {
    await settle();
    expect(document.querySelectorAll(".channels ellipse")).toHaveLength(3);
    expect(document.querySelectorAll(".channels .bead")).toHaveLength(1);
  });

  it("leaves nothing behind", async () => {
    await settle();
    undress();
    expect(document.querySelectorAll("svg, [data-dressed]")).toHaveLength(0);
  });
});

describe("the shapes", () => {
  it("never write a number SVG cannot read", () => {
    for (const k of [0.5, 1]) {
      for (const reach of [0, 6, 60, 200]) expect(bay(120, 20, reach, k, 14)).not.toMatch(/NaN|Infinity|e-/);
    }
    for (const width of [30, 112]) expect(hill(14, 14 + width, 300, 40, 0, 1, 2)).not.toMatch(/NaN|Infinity|e-/);
    expect(wave(0, 8, 2, 3, 1)).not.toMatch(/NaN|Infinity|e-/);
  });

  it("pin the string at both ends", () => {
    expect(wave(100, 8, 3, 3, 1.7)).toMatch(/^M0 8L.*L100 8$/);
  });
});
