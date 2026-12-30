/**
 * The gestures: what the chrome does with a line when something is chosen.
 *
 *   .list        one line runs down the rows and goes around the chosen one
 *   .channels    a dot over every tab, and a bead that jumps to the chosen one
 *   .transport   the ground under the buttons climbs over the primary
 *   range input  the played half of the rail is a string
 *
 * They are drawn from the page's own state -- aria-pressed, aria-selected and
 * the input's value -- so an app calls dress() once and goes on exactly as it
 * was. Without it, chrome.css falls back to a still version of each.
 */

const SVG = "http://www.w3.org/2000/svg";

/** Anything else that is a row of tabs can opt in with data-gesture="tabs". */
const HOSTS = {
  list: ".list",
  tabs: '.channels, [data-gesture="tabs"]',
  transport: ".transport",
  range: 'input[type="range"]:not([data-gesture="none"])',
} as const;
const ANY = Object.values(HOSTS).join(", ");

interface Gesture {
  /** Read the layout. Only called after something changed. */
  measure(): void;
  /** Draw one frame; `still` means jump straight to the end state. */
  draw(clock: number, dt: number, still: boolean): void;
  /** Take everything back off the page. */
  remove(): void;
}

const n = (value: number): string => String(Math.round(value * 100) / 100);

/** Move toward a goal at a rate that does not depend on the frame rate. */
const ease = (value: number, goal: number, rate: number, dt: number): number => {
  const next = goal + (value - goal) * Math.exp(-rate * dt);
  return Math.abs(next - goal) < 0.02 ? goal : next;
};

function layer(host: Element): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "gesture");
  svg.setAttribute("aria-hidden", "true");
  host.append(svg);
  return svg;
}

function shape<K extends "path" | "ellipse">(svg: SVGSVGElement, name: K): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, name);
  svg.append(el);
  return el;
}

const CHOSEN = ["aria-pressed", "aria-selected", "aria-current"];
const chosenIn = (items: readonly Element[]): number =>
  items.findIndex(
    (el) => CHOSEN.some((attribute) => el.getAttribute(attribute) === "true"),
  );

/* ----------------------------------------------------------------- list -- */

/** A small difference that belongs to a place: the same there every time. */
const stray = (point: number, where: number): number => Math.sin(point * 2.4 + where);

/**
 * Down the list, out around one row, and back. The straights are straight and
 * every join is smooth; only the corners differ, by a pixel or three, so each
 * row gets its own. `k` is the row's size against the 40px it was drawn at.
 */
export function bay(height: number, middle: number, reach: number, k: number, over: number): string {
  const e = (point: number, size: number): number => stray(point, middle / (17 * k)) * size * k;
  const x = 0.5;
  // Corners shrink with the reach, so the line can also lie flat.
  const fit = Math.min(1, reach / (60 * k));
  const enter = (13 * k + e(1, 2)) * fit;
  const leave = (17 * k + e(2, 2)) * fit;
  const top = middle - 16.5 * k + e(3, 0.5);
  const low = middle + 16.5 * k + e(4, 0.5);
  const near = top + 1.2 * k + e(5, 0.4);
  const tip = middle + 1.5 * k + e(6, 1.2);
  const a = reach - (19 * k + e(7, 2)) * fit;
  const b = reach - (23 * k + e(8, 2)) * fit;
  const third = (a - enter) / 3;
  return (
    `M${x} ${n(Math.min(-over, top - enter))}V${n(top - enter)}` +
    `C${x} ${n(top - enter * 0.4)} ${n(enter * 0.4)} ${n(top)} ${n(enter)} ${n(top)}` +
    `C${n(enter + third)} ${n(top)} ${n(a - third)} ${n(near)} ${n(a)} ${n(near)}` +
    `C${n(a + (reach - a) * 0.62)} ${n(near)} ${n(reach)} ${n(tip - 9 * k)} ${n(reach)} ${n(tip)}` +
    `C${n(reach)} ${n(tip + 8.5 * k)} ${n(b + (reach - b) * 0.58)} ${n(low)} ${n(b)} ${n(low)}` +
    `H${n(leave)}C${n(leave * 0.4)} ${n(low)} ${x} ${n(low + leave * 0.4)} ${x} ${n(low + leave)}` +
    `V${n(Math.max(height + over, low + leave))}`
  );
}

function list(host: HTMLElement): Gesture {
  const svg = layer(host);
  const line = shape(svg, "path");
  let [height, goal, width, k] = [0, 0, 0, 1];
  let [middle, reach] = [-1, 0];
  let drawn = "";
  return {
    measure() {
      if (svg.parentNode !== host) host.append(svg);
      const rows = [...host.querySelectorAll<HTMLElement>(".list-row")];
      const row = rows[chosenIn(rows)];
      height = rows.length ? host.clientHeight : 0;
      width = 0;
      if (!row) return;
      const name = row.querySelector<HTMLElement>(".list-name") ?? row;
      k = Math.min(1, (row.offsetHeight / 2 - 1.5) / 16.5);
      goal = row.offsetTop + row.offsetHeight / 2;
      width = Math.min(row.offsetLeft + row.offsetWidth, name.offsetLeft + name.offsetWidth + 22 * k);
      if (middle < 0) [middle, reach] = [goal, width];
    },
    draw(_clock, dt, still) {
      middle = still ? goal : ease(middle, goal, 11, dt);
      // It draws in while it travels and swells again on arrival.
      const near = Math.max(0, 1 - Math.abs(goal - middle) / (24 * k));
      const target = width ? 12 * k + (width - 12 * k) * near : 0;
      reach = still ? target : ease(reach, target, 14, dt);
      const over = k < 1 ? 5 : 14;
      const next = !height ? "" : reach ? bay(height, middle, reach, k, over) : `M.5 ${-over}V${height + over}`;
      if (next !== drawn) line.setAttribute("d", (drawn = next));
    },
    remove: () => svg.remove(),
  };
}

/* ----------------------------------------------------------------- tabs -- */

const BEAD = 3.5;
/* One jump, in seconds: gather, fly, and a small second bounce. */
const CROUCH = 0.08;
const FLY = 0.34;
const BOUNCE = 0.16;
const DONE = CROUCH + FLY + BOUNCE;

interface Tab {
  el: HTMLElement;
  dot: SVGEllipseElement;
  centre: number;
  size: number;
  sink: number;
  speed: number;
}

function tabs(host: HTMLElement): Gesture {
  const svg = layer(host);
  const bead = shape(svg, "ellipse");
  bead.setAttribute("class", "bead");
  let items: Tab[] = [];
  let [chosen, t, rest, lean] = [-1, DONE, 0, 0];
  let near: HTMLElement | null = null;
  let landed = true;
  /* Where the bead is, and where this jump began. */
  let [x, y, fromX, fromY] = [0, 0, 0, 0];

  const place = (el: SVGEllipseElement, cx: number, cy: number, rx: number, ry: number): void => {
    el.setAttribute("cx", n(cx));
    el.setAttribute("cy", n(cy));
    el.setAttribute("rx", n(rx));
    el.setAttribute("ry", n(ry));
  };
  const enter = (event: Event): void => {
    near = (event.target as Element).closest?.<HTMLElement>("button, a, [role='tab']") ?? null;
  };
  const leave = (): void => {
    near = null;
  };
  host.addEventListener("pointerover", enter);
  host.addEventListener("pointerleave", leave);

  return {
    measure() {
      if (svg.parentNode !== host) host.append(svg);
      const found = [...host.querySelectorAll<HTMLElement>("button, a, [role='tab']")];
      for (const tab of items) if (!found.includes(tab.el)) tab.dot.remove();
      items = found.map((el) => {
        const old = items.find((tab) => tab.el === el);
        const tab = old ?? { el, dot: shape(svg, "ellipse"), centre: 0, size: 0, sink: 0, speed: 0 };
        tab.centre = el.offsetLeft + el.offsetWidth / 2;
        return tab;
      });
      svg.append(bead);
      const was = rest;
      rest = (items[0]?.el.offsetTop ?? 0) - 1;
      const next = chosenIn(found);
      const goal = items[next]?.centre ?? 0;
      if (next < 0 || chosen < 0) {
        [x, y, t, landed] = [goal, rest, DONE, true];
      } else if (next !== chosen) {
        const before = items[chosen];
        if (before && landed) before.speed += 45;
        // A new jump starts from wherever the bead is, even in the air.
        [fromX, fromY, t, landed] = [x, y, 0, false];
      } else if (was !== rest) {
        fromY += rest - was;
      }
      chosen = next;
    },
    draw(_clock, dt, still) {
      const target = items[chosen];
      if (still) [t, landed] = [DONE, true];
      t = Math.min(DONE, t + dt);
      const goal = target?.centre ?? x;
      let stretch = 0;
      if (t < CROUCH) {
        const k = Math.sin((t / CROUCH) * Math.PI * 0.5);
        stretch = -0.9 * k;
        [x, y] = [fromX, fromY + 0.9 * k];
      } else if (t < CROUCH + FLY) {
        const k = (t - CROUCH) / FLY;
        // As high as the distance asks for, or as the row has room for.
        const height = Math.max(3, Math.min(16, 9 + Math.abs(goal - fromX) / 16, rest - BEAD - 1));
        x = fromX + (goal - fromX) * k;
        y = fromY + (rest - fromY) * k - height * 4 * k * (1 - k);
        stretch = 0.9 * Math.abs(1 - 2 * k);
      } else {
        if (!landed) {
          landed = true;
          if (target) target.speed += 95;
        }
        const k = (t - CROUCH - FLY) / BOUNCE;
        x = goal;
        y = rest - 3.5 * 4 * k * (1 - k);
        stretch = -1.1 * Math.max(0, 1 - k * 4);
      }
      // It leans toward whatever tab the pointer is on.
      const over = items.find((tab) => tab.el === near);
      const pull = over && over !== target && t === DONE ? Math.sign(over.centre - goal) * 3 : 0;
      lean = still ? 0 : ease(lean, pull, 14, dt);

      for (const tab of items) {
        // The word is on a spring: it gives when the bead lands on it.
        if (still) tab.sink = tab.speed = 0;
        else {
          tab.speed += (-520 * tab.sink - 20 * tab.speed) * dt;
          tab.sink += tab.speed * dt;
        }
        if (Math.abs(tab.sink) + Math.abs(tab.speed) < 0.02) tab.sink = tab.speed = 0;
        const move = tab.sink ? `translateY(${n(tab.sink)}px)` : "";
        if (tab.el.style.transform !== move) tab.el.style.transform = move;
        const size = tab === target ? 0 : tab === over ? 2.25 : 1.5;
        tab.size = still ? size : ease(tab.size, size, 12, dt);
        place(tab.dot, tab.centre, rest, tab.size, tab.size);
      }
      const ride = landed ? (target?.sink ?? 0) : 0;
      const show = target ? 1 : 0;
      place(bead, x + lean, y + ride, (BEAD - stretch) * show, (BEAD + stretch) * show);
    },
    remove() {
      host.removeEventListener("pointerover", enter);
      host.removeEventListener("pointerleave", leave);
      for (const tab of items) tab.el.style.transform = "";
      svg.remove();
    },
  };
}

/* ------------------------------------------------------------ transport -- */

/** Along the ground, up over the word, and on; the far side is a bit gentler. */
export function hill(
  from: number,
  to: number,
  end: number,
  height: number,
  lift: number,
  stir: number,
  clock: number,
): string {
  const g = height - 0.5;
  const top = (3.5 * height) / 40 - lift;
  // Drawn over a 112px button; a shorter one gets a proportionally tighter top.
  const s = Math.min(1, (to - from) / 112);
  const start = to + 16;
  let d =
    `M0 ${n(g)}H${n(from - 12)}C${n(from + 6 * s)} ${n(g)} ${n(from + 2 * s)} ${n(top)} ${n(from + 27 * s)} ${n(top)}` +
    `C${n(from + 45 * s)} ${n(top)} ${n(to - 46 * s)} ${n(top + 1.2)} ${n(to - 32 * s)} ${n(top + 1.2)}` +
    `C${n(to - 5 * s)} ${n(top + 1.2)} ${n(to - 6 * s)} ${n(g)} ${n(start)} ${n(g)}`;
  if (stir > 0) {
    for (let x = start + 2; x < end; x += 2) {
      const t = (x - start) / (end - start);
      d += `L${n(x)} ${n(g + Math.sin((x - start) / 8 - clock * 9) * 2.5 * stir * Math.sin(t * Math.PI))}`;
    }
  }
  return `${d}H${n(Math.max(end, start))}`;
}

function transport(host: HTMLElement): Gesture {
  const svg = layer(host);
  const line = shape(svg, "path");
  let [from, to, end, height, lift, stir] = [0, 0, 0, 0, 0, 0];
  let primary: HTMLElement | null = null;
  let drawn = "";
  return {
    measure() {
      if (svg.parentNode !== host) host.append(svg);
      primary = host.querySelector<HTMLElement>(".primary");
      if (!primary) return;
      from = primary.offsetLeft;
      to = from + primary.offsetWidth;
      end = host.clientWidth;
      height = primary.offsetTop + primary.offsetHeight;
    },
    draw(clock, dt, still) {
      let next = "";
      if (primary && height) {
        const live = host.dataset["live"] === "true";
        const up = primary.matches(":hover:not(:disabled)") ? 2 : 0;
        lift = still ? 0 : ease(lift, up, 12, dt);
        stir = still ? 0 : ease(stir, live ? 1 : 0, 6, dt);
        next = hill(from, to, end, height, lift, stir, clock);
      }
      if (next !== drawn) line.setAttribute("d", (drawn = next));
    },
    remove: () => svg.remove(),
  };
}

/* ---------------------------------------------------------------- range -- */

/** A string from 0 to `end`, pinned at both. `waves` counts per 100px. */
export function wave(end: number, y: number, swing: number, waves: number, clock: number): string {
  let d = `M0 ${y}`;
  for (let x = 2; x < end; x += 2) {
    const lift = Math.sin((x / 100) * waves * Math.PI * 2 - clock * 4) * swing * Math.sin((x / end) * Math.PI);
    d += `L${x} ${n(y + lift)}`;
  }
  return `${d}L${n(end)} ${y}`;
}

function range(input: HTMLInputElement): Gesture {
  const host = input.parentElement ?? document.body;
  const svg = layer(host);
  const line = shape(svg, "path");
  let [width, middle, filled] = [0, 0, -1];
  return {
    measure() {
      if (svg.parentNode !== host) host.append(svg);
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      width = input.offsetWidth;
      middle = input.offsetHeight / 2;
      svg.style.left = `${input.offsetLeft}px`;
      svg.style.top = `${input.offsetTop}px`;
    },
    draw(clock, _dt, still) {
      if (!width) return;
      const min = Number(input.min || 0);
      const max = Number(input.max || 100);
      const share = max > min ? (Number(input.value) - min) / (max - min) : 0;
      if (share !== filled) {
        filled = share;
        input.style.setProperty("--fill", `${n(share * 100)}%`);
      } else if (still) return;
      // The thumb is 3px wide, so its centre stops short of either end.
      const end = 1.5 + share * (width - 3);
      // More is deeper, unless the slider sets a rate: then more is tighter.
      const tight = input.dataset["wave"] === "tight";
      const swing = tight ? 1.6 : 0.6 + share * 3;
      line.setAttribute("d", wave(end, middle, swing, tight ? 1.5 + share * 7 : 3, still ? 3 : clock));
    },
    remove() {
      input.style.removeProperty("--fill");
      svg.remove();
    },
  };
}

/* ---------------------------------------------------------------- dress -- */

function make(el: HTMLElement): Gesture {
  if (el.matches(HOSTS.range)) return range(el as HTMLInputElement);
  if (el.matches(HOSTS.list)) return list(el);
  if (el.matches(HOSTS.transport)) return transport(el);
  return tabs(el);
}

/**
 * Draw the gestures on everything under `root`, now and as it changes: hosts
 * added later are picked up, and a list an app rebuilds keeps its line.
 * Returns the function that takes them off again.
 */
export function dress(root?: HTMLElement): () => void {
  if (typeof document === "undefined" || typeof requestAnimationFrame === "undefined") return () => {};
  const scope = root ?? document.body;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const dressed = new Map<Element, Gesture>();
  const dirty = new Set<Element>();
  const sizes =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          for (const { target } of entries) {
            const host = dressed.has(target) ? target : target.closest(ANY);
            if (host) dirty.add(host);
          }
        });

  const scan = (): void => {
    for (const [el, gesture] of dressed) {
      if (scope.contains(el)) continue;
      gesture.remove();
      sizes?.unobserve(el);
      dressed.delete(el);
      dirty.delete(el);
    }
    for (const el of scope.querySelectorAll<HTMLElement>(ANY)) {
      if (dressed.has(el)) continue;
      el.dataset["dressed"] = "";
      dressed.set(el, make(el));
      dirty.add(el);
      sizes?.observe(el);
    }
  };

  const isElement = (node: Node): boolean => node.nodeType === 1 && !(node instanceof SVGElement);
  const changes = new MutationObserver((records) => {
    let rescan = false;
    for (const { type, target, addedNodes, removedNodes } of records) {
      if (type === "childList" && !rescan) {
        rescan = [...addedNodes].some(isElement) || [...removedNodes].some(isElement);
      }
      const el = target.nodeType === 1 ? (target as Element) : target.parentElement;
      const host = el?.closest(ANY);
      if (host && dressed.has(host)) dirty.add(host);
    }
    if (rescan) scan();
  });

  scan();
  changes.observe(scope, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...CHOSEN, "class", "hidden"],
  });
  // A late web font changes every width without changing any element.
  const all = (): void => dressed.forEach((_, el) => dirty.add(el));
  void document.fonts?.ready.then(all);

  let last = 0;
  let clock = 0;
  let request = requestAnimationFrame(function frame(now) {
    request = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50) / 1000;
    last = now;
    clock += dt;
    // Every read before any write, so a frame costs one layout at most.
    for (const el of dirty) dressed.get(el)?.measure();
    dirty.clear();
    const still = calm?.matches ?? false;
    for (const gesture of dressed.values()) gesture.draw(clock, dt, still);
  });

  return () => {
    cancelAnimationFrame(request);
    changes.disconnect();
    sizes?.disconnect();
    for (const [el, gesture] of dressed) {
      gesture.remove();
      delete (el as HTMLElement).dataset["dressed"];
    }
    dressed.clear();
  };
}
