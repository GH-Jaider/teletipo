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
2. **A section is opened by a one-pixel rule with its title at the start of it**, not boxed in.
3. **Straight rules, flat fills, no shadows.** Only what is chosen or alive curves, which is why
   the eye finds it.
4. **White marks what is chosen, pink marks what acts.** Every other colour belongs to the
   subject of the page: a body, a keyword, a state.
5. **Each kind of control has a gesture of its own.** A line goes around a row, a bead jumps
   between tabs, brackets hold an option, a slider's played half is a string.

---

## Install

```bash
npm i teletipo          # publish pending -- until then:
npm i github:GH-Jaider/teletipo#v0.2.1   # a tag, so updates are deliberate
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

### The gestures

The line, the bead and the string are drawn by one call, from the state the page already keeps in
`aria-pressed`, `aria-selected`, `aria-current` and the inputs' own values:

```ts
import { dress } from "teletipo";

const undress = dress(); // everything under <body>, including what is added later
```

| markup | gesture |
|---|---|
| `.list` > `.list-row` | a line down the rows that goes around the chosen one |
| `.channels`, or anything with `data-gesture="tabs"` | a dot over each tab and a bead on the chosen one |
| `.transport` with one `.primary` | the ground climbs over the primary; `data-live="true"` makes it ripple |
| `input[type="range"]` | the played half is a string, deeper with the value; `data-wave="tight"` tightens it instead |

`.rate-option` and `.option` get their brackets from the stylesheet alone. A page that never calls
`dress()` still marks every choice, just without motion, and `prefers-reduced-motion` is honoured.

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
| Chrome primitives (masthead, panels, lists, transport, statusbar, about dialog) and their gestures | domain canvases and their drawing |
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

dress(root?: HTMLElement): () => void   // draws the gestures; returns the undo

isLight(hex: string): boolean       // measured brightness > 128
```

---

## Adding a palette

Four palettes ship: **charm** (the default, bone on warm near-black with one pink), **matte** (true
black, untinted greys), **ember** (warm retro, gruvbox lineage) and **paper** (light, ink rules).
A new one is three edits:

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
npm run dev         # the demo at http://localhost:5173
npm test            # vitest, happy-dom
npm run typecheck
npm run build:dts   # declarations to dist/types/
```

The demo has two pages: `demo/index.html`, the front page, and `demo/kitchen.html`, every chrome
primitive at once, wired the way an app wires them. The second is the visual regression target:
correct under all four themes. Layout styles there are app-side on purpose — they demonstrate
where the library's job ends.

### Releasing

Raise `version` in package.json and push to `main`. The release workflow runs the tests and tags
the commit. Collisions and Karel look for a newer tag every six hours; each installs it, runs its
own tests and build, and only if they pass commits it to its `main` and deploys. A version that
breaks one of them stays out of it, and the failed run is the notice.

## Licence

MIT.
