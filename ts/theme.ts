/**
 * Theme switching: the document attribute, persistence and change notification.
 *
 * The palettes themselves live in the stylesheet, not here. That keeps a
 * colour written down exactly once -- the chrome takes it through `var(--x)`
 * and scripts read the same property back. This module only decides which
 * palette is active and tells people when that changes; turning custom
 * properties into values is readTokens.ts's job.
 */

/** A theme as the picker UI needs to know it: an id and a human label. */
export interface ThemeMeta {
  id: string;
  label: string;
}

export const THEMES: readonly ThemeMeta[] = [
  { id: "charm", label: "charm" },
  { id: "matte", label: "matte" },
  { id: "ember", label: "ember" },
  { id: "paper", label: "paper" },
];

export const DEFAULT_THEME = "charm";

const DEFAULT_STORAGE_KEY = "teletipo.theme";

export interface ThemeControllerOptions {
  /**
   * localStorage key. Each app passes its own ("collisions.theme",
   * "karel.theme"); sharing one would make two labs stomp on each other's
   * choice. Default: "teletipo.theme".
   */
  storageKey?: string;
  /** Which palette is bare-`:root`. Default: DEFAULT_THEME. */
  defaultTheme?: string;
}

export interface ThemeController {
  /** The key this controller reads and writes its choice under. */
  readonly storageKey: string;

  /** The id of the active theme, in the form `setTheme` accepts back. */
  currentTheme(): string;

  /**
   * Switch to `id`.
   *
   * The default palette is the bare `:root` rule, so it is expressed by the
   * absence of the attribute rather than by a value -- anything else would
   * have the stylesheet carry the same palette twice. An id outside THEMES
   * is ignored rather than thrown.
   */
  setTheme(id: string): void;

  /**
   * Adopt the stored theme.
   *
   * A small inline script built by antiFlashScript() does this in the
   * document head too, before first paint, so the page never flashes the
   * default palette. This is the fallback for when that script did not run.
   */
  restoreTheme(): void;

  /**
   * Called after the palette changes, once the new one is already resolvable.
   * Returns the function that unsubscribes.
   */
  onChange(listener: () => void): () => void;
}

export function createTheme(options?: ThemeControllerOptions): ThemeController {
  const storageKey = options?.storageKey ?? DEFAULT_STORAGE_KEY;
  const defaultTheme = options?.defaultTheme ?? DEFAULT_THEME;

  const listeners = new Set<() => void>();

  function currentTheme(): string {
    if (typeof document === "undefined") {
      // No document to read an attribute off: tests, node. The answer is
      // still well-formed, because callers compare against it.
      return defaultTheme;
    }
    return document.documentElement.dataset["theme"] ?? defaultTheme;
  }

  function setTheme(id: string): void {
    if (!THEMES.some((entry) => entry.id === id)) return;
    // The default palette is the bare `:root` rule, so it is expressed by
    // the absence of the attribute rather than by a value.
    if (typeof document !== "undefined") {
      if (id === defaultTheme) delete document.documentElement.dataset["theme"];
      else document.documentElement.dataset["theme"] = id;
    }
    try {
      localStorage.setItem(storageKey, id);
    } catch {
      // Private browsing, or storage disabled. The theme still applies for
      // this visit; only remembering it fails, which is not worth
      // interrupting for.
    }
    for (const listener of listeners) listener();
  }

  function restoreTheme(): void {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored && stored !== currentTheme()) setTheme(stored);
      // An id no longer in THEMES falls through setTheme's check and is
      // dropped: a renamed theme must not strand the page on an attribute
      // nothing styles.
    } catch {
      // Nothing to restore.
    }
  }

  function onChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { storageKey, currentTheme, setTheme, restoreTheme, onChange };
}
