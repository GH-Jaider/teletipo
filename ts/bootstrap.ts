/**
 * The anti-flash script.
 *
 * Runs before first paint so a stored theme never flashes the default palette
 * on the way in. Deliberately tiny and dependency-free: it exists because the
 * module that manages themes properly cannot run yet -- the bundle loads
 * after the stylesheet, and by then the browser has already painted once.
 */

/**
 * Returns the tiny dependency-free script body apps inline in `<head>` BEFORE
 * the stylesheet, so a stored theme never flashes the default palette.
 *
 * Every string is JSON.stringify-ed into the output rather than spliced in
 * raw: this text is pasted into HTML documents, so the quotes have to be
 * trustworthy by construction, not by review. The stored id is checked
 * against the known set before it is applied.
 */
export function antiFlashScript(options: {
  storageKey: string;
  /** Valid ids; a renamed/stale stored id must be ignored. */
  themes: readonly string[];
}): string {
  const storageKey = JSON.stringify(options.storageKey);
  const known = JSON.stringify(options.themes);
  return `// Runs before first paint so a stored theme never flashes the default
// palette on the way in. Deliberately tiny and dependency-free.
try {
  var stored = localStorage.getItem(${storageKey});
  // Checked against the known set: a theme that has since been renamed
  // would otherwise leave the page on an attribute nothing styles and
  // no swatch matches.
  if (${known}.indexOf(stored) >= 0) {
    document.documentElement.dataset.theme = stored;
  }
} catch (e) {}
`;
}
