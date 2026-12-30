import "../css/index.css";
import "./style.css";
import { createTheme, dress, THEMES } from "../ts/index";
import { clamp, smooth } from "./halftone";
import { teletype } from "./scenes";

const $ = <T extends Element>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`teletipo demo: missing ${selector}`);
  return el;
};

/* ---------------------------------------------------------------- theme -- */

const theme = createTheme({ storageKey: "teletipo.demo" });
theme.restoreTheme();
const swatches = THEMES.map(({ id, label }) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-swatch";
  button.dataset["theme"] = id;
  button.title = label;
  button.setAttribute("aria-label", `theme: ${label}`);
  button.addEventListener("click", () => theme.setTheme(id));
  $("#themes").append(button);
  return button;
});
const syncSwatches = (): void => {
  for (const swatch of swatches) {
    swatch.setAttribute("aria-pressed", String(swatch.dataset["theme"] === theme.currentTheme()));
  }
};
syncSwatches();
theme.onChange(() => {
  syncSwatches();
  printed = "";
});

/* ------------------------------------------------------------- controls -- */

for (const group of document.querySelectorAll("[data-choice]")) {
  const options = group.querySelectorAll("button");
  for (const option of options) {
    option.addEventListener("click", () => {
      for (const other of options) other.setAttribute("aria-pressed", String(other === option));
    });
  }
}

for (const [id, unit] of [["speed", "baud"], ["volume", "%"]] as const) {
  const input = $<HTMLInputElement>(`#${id}`);
  const sync = (): void => {
    $(`#${id}-out`).textContent = `${input.value} ${unit}`;
  };
  input.addEventListener("input", sync);
  sync();
}

$("#copy").addEventListener("click", async () => {
  const note = $("#copied");
  try {
    await navigator.clipboard.writeText("npm i github:GH-Jaider/teletipo");
    note.textContent = "copied";
  } catch {
    note.textContent = "copy failed";
  }
  setTimeout(() => (note.textContent = "copy"), 1400);
});

const send = $<HTMLButtonElement>("#send");
send.addEventListener("click", () => {
  const line = send.parentElement;
  if (!line || line.dataset["live"]) return;
  line.dataset["live"] = "true";
  send.textContent = "sending";
  setTimeout(() => {
    delete line.dataset["live"];
    send.textContent = "sent";
    setTimeout(() => (send.textContent = "send"), 1400);
  }, 1800);
});

dress();

/* -------------------------------------------------------------- machine -- */
/* Round dots on a true triangular screen, sized continuously, so the shading
   has no steps in it. The dots are printed once; only the signal moves. */

const canvas = $<HTMLCanvasElement>("#machine");
const proof = document.createElement("canvas");
const plate = teletype(false);
const CELL = 3.2;
const still = matchMedia("(prefers-reduced-motion: reduce)");
let printed = "";

function print(width: number, height: number, scale: number): void {
  canvas.width = proof.width = Math.round(width * scale);
  canvas.height = proof.height = Math.round(height * scale);
  const ctx = proof.getContext("2d");
  if (!ctx) return;
  const style = getComputedStyle(document.documentElement);
  const inks = {
    body: style.getPropertyValue("--text"),
    sky: style.getPropertyValue("--text"),
    red: style.getPropertyValue("--pink"),
  };
  ctx.scale(scale, scale);
  const rise = CELL * Math.sqrt(0.75);
  for (let row = 0; row * rise < height; row++) {
    for (let x = row % 2 ? CELL / 2 : 0; x < width; x += CELL) {
      const y = row * rise;
      // Four readings to a dot, so an edge lands between two sizes instead of
      // jumping from one row to the next.
      let tone = 0;
      let ink: "body" | "sky" | "red" = "sky";
      for (let i = 0; i < 4; i++) {
        const u = x + (i % 2 ? 0.25 : -0.25) * CELL;
        const v = y + (i > 1 ? 0.25 : -0.25) * CELL;
        const sample = plate.scene((u * 2 - width) / height, 1 - (v * 2) / height);
        tone += sample.tone / 4;
        if (sample.ink === "red" || ink === "sky") ink = sample.ink;
      }
      // The desk dissolves before it reaches any edge of the picture.
      if (ink === "sky") {
        const dx = (x / width - 0.5) / 0.47;
        const dy = (y / height - 0.68) / 0.3;
        tone *= 1 - smooth(0.25, 1, Math.hypot(dx, dy));
      }
      const r = Math.sqrt(clamp(tone)) * CELL * 0.54;
      if (r < 0.12) continue;
      ctx.fillStyle = inks[ink];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx || !width || !height) return;
  const scale = Math.max(1, devicePixelRatio);
  const key = `${width}x${height}@${scale}`;
  if (key !== printed) {
    printed = key;
    print(width, height, scale);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(proof, 0, 0);
  ctx.scale(scale, scale);
  const { lines, nodes } = plate.signal(still.matches ? 1.6 : now / 1000);
  const px = ([x, y]: readonly [number, number]): [number, number] => [
    (x * height + width) / 2,
    ((1 - y) / 2) * height,
  ];
  const pink = getComputedStyle(document.documentElement).getPropertyValue("--pink").trim();
  // The line leaves the picture by thinning out, not by hitting its edge.
  const away = ctx.createLinearGradient(width * 0.84, 0, width, 0);
  away.addColorStop(0, pink);
  away.addColorStop(1, `${pink}00`);
  ctx.strokeStyle = ctx.fillStyle = away;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (const line of lines) line.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
  ctx.stroke();
  const pulse = nodes[1];
  if (pulse) {
    ctx.beginPath();
    ctx.arc(...px(pulse.at), 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
requestAnimationFrame(frame);
