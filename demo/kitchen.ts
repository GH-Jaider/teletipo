/**
 * The kitchen sink: every chrome primitive on one page, wired the way an app
 * wires them. It doubles as living documentation -- what you see here is what
 * the library ships, and nothing on the page is styled outside chrome.css.
 *
 * Layout lives in kitchen.css (app-side by policy); this file builds the pieces
 * that must come from data -- the theme swatches -- and connects the rest to a
 * small simulation, so every control has something true to drive.
 */

import "../css/index.css";
import "./kitchen.css";
import { createTheme, dress, THEMES } from "../ts/index";

/** querySelector with the empty case made loud instead of a silent null. */
function $<T extends Element = Element>(selector: string): T {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`teletipo demo: missing element ${selector}`);
  return el as T;
}

/* ------------------------------------------------------------------ theme -- */

const theme = createTheme({ storageKey: "teletipo.demo" });
theme.restoreTheme();

// One swatch per theme, each painted in its own palette no matter which one
// is active -- chrome.css keys the painting off data-theme.
const swatches = THEMES.map((meta) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-swatch";
  button.dataset["theme"] = meta.id;
  // The box paints; the label is for the ear and the tooltip only.
  button.setAttribute("aria-label", `theme: ${meta.label}`);
  button.title = meta.label;
  button.addEventListener("click", () => theme.setTheme(meta.id));
  $("#themes").append(button);
  return button;
});

/** Keep aria-pressed honest whenever the palette changes. */
function syncSwatches(): void {
  const current = theme.currentTheme();
  for (const swatch of swatches) {
    swatch.setAttribute(
      "aria-pressed",
      String(swatch.dataset["theme"] === current),
    );
  }
}
syncSwatches();
theme.onChange(syncSwatches);

/* --------------------------------------------------------------- channels -- */

const channels = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".channel"),
);

channels.forEach((channel) => {
  channel.addEventListener("click", () => {
    for (const other of channels) {
      other.setAttribute("aria-selected", String(other === channel));
    }
    document
      .getElementById(channel.dataset["target"] ?? "")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

/* ---------------------------------------------------------------- machine -- */
/* A small simulation so the readouts have something true to report. It is not
   physics; it exists so that transport, rate and sliders demonstrably move
   the numbers they claim to move. */

const state = {
  running: true,
  rate: 1,
  ticks: 0,
  gravity: 9.81,
  restitution: 1,
};

// The readouts are the number spans; their parents carry the state classes.
const readouts = {
  ticks: $<HTMLElement>("#metric-ticks"),
  energy: $<HTMLElement>("#metric-energy"),
  fps: $<HTMLElement>("#metric-fps"),
};

/**
 * The `.metric-value` a number span sits in. The .touched flash paints that
 * whole cell (background inversion), never just the digits.
 */
function valueBox(of: HTMLElement): HTMLElement | null {
  return of.closest(".metric-value") as HTMLElement | null;
}

/** The frame-rate row, which its toggle hides whole rather than empties. */
const fpsRow = readouts.fps.closest(".metric") as HTMLElement | null;

/** One tick of the machine: advance, then let the readouts follow. */
function tick(): void {
  state.ticks += 1;
  renderMachine();
}

function renderMachine(): void {
  readouts.ticks.textContent = String(state.ticks);
  // Kinetic energy of a body dropped under the current settings, sampled at
  // the top of its swing. Any moving figure would do; this one answers to
  // both sliders, which is the point.
  const swing = Math.abs(Math.sin(state.ticks / 9));
  readouts.energy.textContent = (
    state.restitution * state.gravity * swing
  ).toFixed(3);
}

const TICK_MS = 500;
let timer: number | undefined;

/** Restart the interval from scratch whenever pace or running changes. */
function schedule(): void {
  window.clearInterval(timer);
  if (state.running) timer = window.setInterval(tick, TICK_MS / state.rate);
}

/* --------------------------------------------------------------- controls -- */

function wireRange(
  selector: string,
  apply: (value: number) => void,
): void {
  const input = $<HTMLInputElement>(selector);
  const readout = $<HTMLElement>(`${selector}-value`);
  input.addEventListener("input", () => {
    const value = Number(input.value);
    apply(value);
    readout.textContent = value.toFixed(2);
  });
}

wireRange("#control-gravity", (v) => {
  state.gravity = v;
});
wireRange("#control-restitution", (v) => {
  state.restitution = v;
});

/* -------------------------------------------------------------- transport -- */

const playGlyph = $<HTMLElement>("#play .glyph");
const playVerb = $<HTMLElement>("#play-verb");

function setRunning(running: boolean): void {
  state.running = running;
  $<HTMLElement>(".transport").dataset["live"] = String(running);
  playVerb.textContent = running ? "pause" : "play";
  playGlyph.textContent = running ? "\u275A\u275A" : "\u25B6";
  schedule();
}

$<HTMLButtonElement>("#play").addEventListener("click", () =>
  setRunning(!state.running),
);
$<HTMLButtonElement>("#step").addEventListener("click", tick);
$<HTMLButtonElement>("#restart").addEventListener("click", () => {
  state.ticks = 0;
  renderMachine();
});

/* The three rate options are exclusive: exactly one carries aria-pressed. */
const rateOptions = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".rate-option"),
);

for (const option of rateOptions) {
  option.addEventListener("click", () => {
    state.rate = Number(option.dataset["rate"] ?? 1);
    for (const other of rateOptions) {
      other.setAttribute("aria-pressed", String(other === option));
    }
    schedule();
  });
}

/* ---------------------------------------------------------------- toggles -- */

/** Bracketed checkbox: flip aria-pressed, then apply what it means. */
function wireToggle(selector: string, apply: (on: boolean) => void): void {
  const button = $<HTMLButtonElement>(selector);
  const sync = () => apply(button.getAttribute("aria-pressed") === "true");
  button.addEventListener("click", () => {
    button.setAttribute(
      "aria-pressed",
      String(button.getAttribute("aria-pressed") !== "true"),
    );
    sync();
  });
  sync();
}

// Inline display rather than the hidden attribute: .grain and .metric both
// declare display themselves, and an author rule beats the UA's [hidden].
wireToggle("#toggle-grain", (on) => {
  ($(".grain") as HTMLElement).style.display = on ? "" : "none";
});
wireToggle("#toggle-fps", (on) => {
  if (fpsRow) fpsRow.style.display = on ? "" : "none";
});

/* ------------------------------------------------------------------- list -- */

const listRows = Array.from(
  document.querySelectorAll<HTMLButtonElement>("#inventory .list-row"),
);

function selectListRow(target: HTMLButtonElement | null): void {
  for (const row of listRows) {
    row.setAttribute("aria-pressed", String(row === target));
  }
}

for (const row of listRows) {
  row.addEventListener("click", () => selectListRow(row));
}

// shuffle lands somewhere else; clear leaves no cursor at all.
$<HTMLButtonElement>("#shuffle").addEventListener("click", () => {
  const current = listRows.findIndex(
    (row) => row.getAttribute("aria-pressed") === "true",
  );
  const next =
    (current + 1 + Math.floor(Math.random() * (listRows.length - 1))) %
    listRows.length;
  selectListRow(listRows[next] ?? null);
});

$<HTMLButtonElement>("#clear").addEventListener("click", () =>
  selectListRow(null),
);

/* -------------------------------------------------------------- statusbar -- */

/* The state chip walks its states on a timer, so each colour gets its turn
   without anyone operating the page. */
const statusStates = ["running", "paused", "done"];
const statusChip = $<HTMLElement>("#status-state");
let statusIndex = 0;

window.setInterval(() => {
  statusIndex = (statusIndex + 1) % statusStates.length;
  const next = statusStates[statusIndex];
  if (!next) return;
  statusChip.dataset["state"] = next;
  statusChip.textContent = next;
}, 2000);

/* A changed reading inverts for a moment -- chrome.css's .touched. One cell
   takes its turn every couple of seconds. */
const touchedCells = [valueBox(readouts.energy), valueBox(readouts.fps)];
let touchedIndex = 0;

window.setInterval(() => {
  const cell = touchedCells[touchedIndex % touchedCells.length];
  touchedIndex += 1;
  if (!cell) return;
  cell.classList.remove("touched");
  // Force a reflow so a repeat flash on the same cell restarts.
  void cell.offsetWidth;
  cell.classList.add("touched");
  cell.addEventListener(
    "animationend",
    () => cell.classList.remove("touched"),
    { once: true },
  );
}, 2500);

/* Frame rate, counted the honest way. */
let frames = 0;
let lastStamp = performance.now();

function countFrame(now: number): void {
  frames += 1;
  const elapsed = now - lastStamp;
  if (elapsed >= 500) {
    readouts.fps.textContent = String(Math.round((frames * 1000) / elapsed));
    frames = 0;
    lastStamp = now;
  }
  requestAnimationFrame(countFrame);
}
requestAnimationFrame(countFrame);

/* ------------------------------------------------------------------ about -- */

const dialog = $<HTMLDialogElement>("#about-dialog");
$<HTMLButtonElement>("#about-button").addEventListener("click", () =>
  dialog.showModal(),
);
$<HTMLButtonElement>("#about-close").addEventListener("click", () =>
  dialog.close(),
);

/* --------------------------------------------------------------- keyboard -- */

/* The keys the statusbar promises. Skipped while focus sits in an interactive
   control, so space never toggles twice through a focused button. */
function cycleTheme(): void {
  const current = theme.currentTheme();
  const index = THEMES.findIndex((meta) => meta.id === current);
  const next = THEMES[(index + 1) % THEMES.length];
  theme.setTheme(next?.id ?? current);
}

window.addEventListener("keydown", (event) => {
  const target = event.target;
  const held =
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "BUTTON" ||
      target.isContentEditable);
  if (held || event.metaKey || event.ctrlKey || event.altKey) return;

  switch (event.key) {
    case " ":
      event.preventDefault();
      setRunning(!state.running);
      break;
    case "s":
      tick();
      break;
    case "r":
      state.ticks = 0;
      renderMachine();
      break;
    case "t":
      cycleTheme();
      break;
    case "?":
      dialog.showModal();
      break;
  }
});

renderMachine();
schedule();
dress();
