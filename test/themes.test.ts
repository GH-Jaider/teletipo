/**
 * The palettes are the identity, so they are checked like an identity: every
 * theme must declare the whole token set, the swatch previews must all exist,
 * and every colour that claims to be a plain hex literal has to be one --
 * themes.css's own header comment promises canvas code can read these back
 * with getComputedStyle, which only works if no derived colour sneaks in.
 *
 * The stylesheet is parsed as text rather than resolved through a browser:
 * what is being verified here is what is written down, not how a renderer
 * copes with it.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Tests run from the package root (npm test), and vitest's rewritten
// import.meta.url is not a file: URL, so the sheet is addressed from cwd.
const css = readFileSync(resolve("css/themes.css"), "utf8");

/** Colour tokens every palette must carry. Grain is a wash, but each theme
 * tints its own, so it belongs here rather than beside --mono below. */
const CORE_TOKENS = [
  "--bg",
  "--bg-panel",
  "--bg-raised",
  "--line",
  "--line-bright",
  "--text",
  "--text-dim",
  "--text-faint",
  "--pink",
  "--purple",
  "--cyan",
  "--lime",
  "--amber",
  "--green",
  "--red",
  "--blue",
  "--grain",
] as const;

const PALETTE_SELECTORS = [
  ":root",
  '[data-theme="matte"]',
  '[data-theme="ember"]',
  '[data-theme="paper"]',
] as const;

const SWATCH_VARS = [
  "--sw-charm-bg",
  "--sw-charm-a",
  "--sw-charm-b",
  "--sw-matte-bg",
  "--sw-matte-a",
  "--sw-matte-b",
  "--sw-ember-bg",
  "--sw-ember-a",
  "--sw-ember-b",
  "--sw-paper-bg",
  "--sw-paper-a",
  "--sw-paper-b",
] as const;

interface Block {
  selector: string;
  declarations: Map<string, string>;
}

/** Strip comments, then lift every `selector { decl; decl }` into a map. */
function parseBlocks(source: string): Block[] {
  const bare = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: Block[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of bare.matchAll(pattern)) {
    const selector = match[1]?.trim();
    if (!selector) continue;
    const declarations = new Map<string, string>();
    for (const rule of (match[2] ?? "").split(";")) {
      const colon = rule.indexOf(":");
      if (colon < 0) continue;
      const property = rule.slice(0, colon).trim();
      const value = rule.slice(colon + 1).trim();
      if (property && value) declarations.set(property, value);
    }
    blocks.push({ selector, declarations });
  }
  return blocks;
}

const blocks = parseBlocks(css);

function palette(selector: string): Map<string, string> {
  const block = blocks.find((candidate) => candidate.selector === selector);
  if (!block) throw new Error(`no palette block for ${selector}`);
  return block.declarations;
}

describe("themes.css", () => {
  it("has exactly the four palette blocks", () => {
    for (const selector of PALETTE_SELECTORS) {
      expect(blocks.some((block) => block.selector === selector)).toBe(true);
    }
  });

  it.each(PALETTE_SELECTORS)("%s declares every core colour token", (selector) => {
    const declarations = palette(selector);
    for (const token of CORE_TOKENS) {
      expect(declarations.get(token), `${selector} ${token}`).toBeDefined();
    }
  });

  it("declares --mono once, on :root, for every theme to inherit", () => {
    // The face is not a colour and does not change with the palette: one
    // declaration on :root covers all four themes, which is the whole point
    // of the first commitment. A theme block that redefined it would be a
    // second place the face was written down.
    expect(palette(":root").get("--mono")).toBeDefined();
    for (const selector of PALETTE_SELECTORS.slice(1)) {
      expect(palette(selector).has("--mono")).toBe(false);
    }
  });

  it.each(PALETTE_SELECTORS)("%s defines --canvas-bg", (selector) => {
    expect(palette(selector).get("--canvas-bg")).toBeDefined();
  });

  it("declares all twelve swatch previews on :root", () => {
    const root = palette(":root");
    for (const variable of SWATCH_VARS) {
      expect(root.get(variable), variable).toBeDefined();
    }
  });

  it.each(PALETTE_SELECTORS)(
    "%s writes its colours as plain six-digit hexes",
    (selector) => {
      const declarations = palette(selector);
      // mono is a font stack and grain an alpha wash; everything else that
      // is not a var() reference must be exactly #rrggbb.
      for (const [property, value] of declarations) {
        if (property === "--mono" || property === "--grain") continue;
        if (value.startsWith("var(")) continue;
        expect(value, `${selector} ${property}`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    },
  );
});
