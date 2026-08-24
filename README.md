# teletipo

**A terminal user interface that happens to run in a browser.**

The design system shared by [Collisions](https://github.com/GH-Jaider/Collisions-Simulator) and
Karel, extracted so there is exactly one place a colour is written down. It is not a component
framework: no runtime, no virtual DOM, no build step of its own. A stylesheet of tokens, a
stylesheet of chrome drawn with them, and a few hundred lines of TypeScript that switch palettes
and read the tokens back onto a canvas.

Zero dependencies. The whole thing is meant to disappear into whatever uses it.

---

## The five commitments

Everything below follows from five decisions, taken once so they never have to be argued again:

1. **One monospace face for everything**, the numbers included. A terminal has no second font,
   and the even rhythm is most of what makes the look.
2. **Every box is a one-pixel rule with its title cut into the top border**, the way a
   box-drawing character set renders `┌─ TITLE ─────┐`.
3. **Square corners, flat fills, no shadows and no gradients.** A cell either has a colour or it
   does not.
4. **Selection is inverse video**, the terminal idiom — never a soft glow.
5. **Saturated accents against near-black, used sparingly.** Colour marks state; it is not
   decoration.

---

## Install

```bash
npm i teletipo          # publish pending -- until then:
npm i github:GH-Jaider/teletipo
```

```bash
pnpm add teletipo       # or: pnpm add github:GH-Jaider/teletipo
bun add teletipo        # or: bun add github:GH-Jaider/teletipo
```

---

## Usage

Three stylesheets, in dependency order: tokens, then the ground they sit on, then the chrome.

```css
@import "teletipo/themes.css";
@import "teletipo/base.css";
@import "teletipo/chrome.css";
```

`teletipo/index.css` is those three lines as one import, if you would rather have one.

### Wiring the theme

Each application passes its own storage key. Sharing one key between two apps would make them
stomp on each other's choice; the default (`teletipo.theme`) exists so a bare experiment still
remembers.

```ts
import { createTheme } from "teletipo";

const theme = createTheme({ storageKey: "myapp.theme" });
theme.restoreTheme(); // fallback for when the head script did not run

theme.setTheme("ember");
theme.onChange(() => redrawCanvas());
```

### The anti-flash snippet

A stored palette must not flash the default on the way in. The bundle loads after the stylesheet,
and by then the browser has already painted once — so the fix has to be a tiny dependency-free
script inlined in `<head>` *before* the stylesheet. Generate it once and paste it:

```ts
import { antiFlashScript } from "teletipo";
antiFlashScript({ storageKey: "myapp.theme", themes: ["charm", "matte", "ember", "paper"] });
```

which emits exactly this:

```html
<script>
  // Runs before first paint so a stored theme never flashes the default
  // palette on the way in. Deliberately tiny and dependency-free.
  try {
    var stored = localStorage.getItem("myapp.theme");
    // Checked against the known set: a theme that has since been renamed
    // would otherwise leave the page on an attribute nothing styles and
    // no swatch matches.
    if (["charm","matte","ember","paper"].indexOf(stored) >= 0) {
      document.documentElement.dataset.theme = stored;
    }
  } catch (e) {}
</script>
```

### Canvas readback

The chrome takes each colour through `var(--x)`; canvas code reads the same custom property back
with `getComputedStyle`. That is why every value in themes.css has to stay a plain hex literal —
a table of hexes in CSS mirrored by a table of hexes in JavaScript drifts apart the first time
anyone adjusts one of them.

Applications do not add colours to themes.css. They map their domain tokens onto the library's:

```css
/* app-side */
:root {
  --karel: var(--pink);   /* the robot's accent */
  --body-1: var(--cyan);  /* first wall colour */
}
```

and then read those back through a token reader, which caches the resolution and drops the cache
whenever the theme changes:

```ts
const colors = createTokenReader(theme, {
  karel: "--karel",
  body1: "--body-1",
});

ctx.fillStyle = colors.read().karel;
```

### Minimal but complete

```html
<!doctype html>
<html lang="en">
  <head>
    <script>
      /* antiFlashScript output pasted here, verbatim */
      try {
        var stored = localStorage.getItem("myapp.theme");
        if (["charm","matte","ember","paper"].indexOf(stored) >= 0) {
          document.documentElement.dataset.theme = stored;
        }
      } catch (e) {}
    </script>

    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400;0,500;0,700;1,400;1,500&display=swap"
    />
    <link rel="stylesheet" href="node_modules/teletipo/css/index.css" />
  </head>
  <body>
    <div class="grain"></div>
    <header class="masthead">
      <div class="identity">
        <span class="wordmark">MYAPP</span>
      </div>
    </header>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

```ts
// main.ts
import { createTheme } from "teletipo";

createTheme({ storageKey: "myapp.theme" }).restoreTheme();
```

---

## What the library owns, and what it does not

| teletipo owns | stays app-side |
|---|---|
| Design tokens and the four palettes | page grids, benches, scroll containers |
| Chrome primitives (masthead, panels, lists, transport, statusbar, about dialog) | domain canvases and their drawing |
| The theme runtime and the anti-flash bootstrap | domain tokens (`--karel`, `--body-1`) mapped onto library ones |
| The canvas token readback | app widgets built from the primitives |

The line is deliberate: anything with a shape shared across pages lives here; anything with an
opinion about one page does not.

---

## API reference

```ts
createTheme(options?: {
  storageKey?: string;   // default "teletipo.theme"
  defaultTheme?: string; // default DEFAULT_THEME ("charm")
}): ThemeController

interface ThemeController {
  readonly storageKey: string;
  currentTheme(): string;
  setTheme(id: string): void;     // unknown ids are ignored, not thrown
  restoreTheme(): void;           // adopts the stored id if still known
  onChange(listener: () => void): () => void;
}

THEMES: readonly { id: string; label: string }[]   // charm · matte · ember · paper
DEFAULT_THEME: string                              // "charm"

antiFlashScript(options: {
  storageKey: string;
  themes: readonly string[];
}): string                          // a script body to inline in <head>

readTokens<K extends string>(
  properties: Readonly<Record<K, string>>,   // { myName: "--css-name" }
  fallbacks?: Partial<Record<K, string>>,
): Record<K, string>                // caller fallback, else "#888888"

createTokenReader<K extends string>(
  theme: ThemeController,
  properties: Readonly<Record<K, string>>,
  fallbacks?: Partial<Record<K, string>>,
): { read(): Record<K, string>; invalidate(): void }

isLight(hex: string): boolean       // measured brightness > 128
```

---

## Adding a palette

Four palettes ship: **charm** (the default, hot pink on near-black), **matte** (true black,
untinted greys), **ember** (warm retro, gruvbox lineage) and **paper** (light, ink rules). A new
one is three edits:

1. **themes.css** — add a `[data-theme="id"]` block defining the full token set (`--bg`,
   `--bg-panel`, `--bg-raised`, `--line`, `--line-bright`, `--text`, `--text-dim`,
   `--text-faint`, the eight accents, `--grain`; `--canvas-bg` may stay `var(--bg)`). Every value
   a plain hex literal — the canvas layer reads them back with `getComputedStyle`. On `:root`,
   also add the swatch trio `--sw-id-bg`, `--sw-id-a`, `--sw-id-b` as fixed hexes: each swatch has
   to preview its own theme whichever one is active.
2. **theme.ts** — add `{ id, label }` to `THEMES`.
3. **chrome.css** — add the `.theme-swatch[data-theme="id"]` painting rules (background plus its
   two `::before`/`::after` bands).

Nothing else needs to know. The default palette is the bare `:root` rule, expressed by the
*absence* of the attribute rather than by a value — the stylesheet never carries a palette twice.

---

## Development

```bash
npm install
npm run dev         # the kitchen-sink demo at http://localhost:5173
npm test            # vitest, happy-dom
npm run typecheck
npm run build:dts   # declarations to dist/types/
```

The demo page (`demo/`) is both living documentation and the visual regression target: every
chrome primitive on one page, wired the way an app wires them, correct under all four themes.
Layout styles there are app-side on purpose — they demonstrate where the library's job ends.

## Licence

MIT.
