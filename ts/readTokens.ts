/**
 * Bridge from CSS custom properties to typed JavaScript objects.
 *
 * The palettes live in the stylesheet, not here. That keeps a colour written
 * down exactly once -- the chrome takes it through `var(--x)` and this reads
 * the same property back with `getComputedStyle`. The alternative, a table of
 * hexes in TypeScript mirrored by a table of hexes in CSS, drifts apart the
 * first time anyone adjusts one of them.
 *
 * Resolving a custom property is not free, so the whole set is read once per
 * theme change and cached; createTokenReader wires that cache to a
 * ThemeController.
 */

import type { ThemeController } from "./theme";

/**
 * Used whenever neither the stylesheet nor the caller supplies a value. A
 * visible mid-grey beats an empty string silently eaten by canvas APIs, and
 * beats throwing over a missing variable.
 */
const LAST_RESORT = "#888888";

/**
 * Read custom properties off `:root`, trimmed, with fallbacks.
 *
 * Falls back when document is undefined (tests/node): the caller's fallbacks
 * stand in for the stylesheet, since drawing something in slightly stale
 * colours is better than refusing to draw.
 */
export function readTokens<K extends string>(
  properties: Readonly<Record<K, string>>,
  fallbacks?: Partial<Record<K, string>>,
): Record<K, string> {
  const resolved = {} as Record<K, string>;
  // The entries cast is safe: properties is declared Record<K, string>, so
  // every entry's value is a string.
  const entries = Object.entries(properties) as [K, string][];
  let style: CSSStyleDeclaration | null = null;
  // Both globals are checked: an environment that stubs one without the
  // other would otherwise throw from inside the loop.
  if (
    typeof document !== "undefined" &&
    typeof getComputedStyle === "function"
  ) {
    style = getComputedStyle(document.documentElement);
  }
  for (const [key, property] of entries) {
    const value = style?.getPropertyValue(property).trim() ?? "";
    if (value) resolved[key] = value;
    else if (fallbacks?.[key] !== undefined) resolved[key] = fallbacks[key];
    else resolved[key] = LAST_RESORT;
  }
  return resolved;
}

/** A cached reader that invalidates itself whenever the theme changes. */
export interface TokenReader<K extends string> {
  /** The resolved tokens, recomputed only after a theme change. */
  read(): Record<K, string>;
  /** Drop the cache ahead of time; the next read resolves afresh. */
  invalidate(): void;
}

/**
 * Cache the resolution and drop it when the theme changes.
 *
 * Meant to be created once per app and kept: it subscribes to the theme for
 * its whole lifetime. The stylesheet has to be present by the first `read()`
 * for the values to mean anything, same as reading them directly would.
 */
export function createTokenReader<K extends string>(
  theme: ThemeController,
  properties: Readonly<Record<K, string>>,
  fallbacks?: Partial<Record<K, string>>,
): TokenReader<K> {
  let cache: Record<K, string> | null = null;
  theme.onChange(() => {
    cache = null;
  });
  return {
    read(): Record<K, string> {
      if (!cache) cache = readTokens(properties, fallbacks);
      return cache;
    },
    invalidate(): void {
      cache = null;
    },
  };
}

/** Perceived brightness, on the usual weighted-RGB approximation. */
export function isLight(hex: string): boolean {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const int = Number.parseInt(full, 16);
  if (!Number.isFinite(int)) return false;
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}
