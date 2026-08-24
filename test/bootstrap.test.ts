/**
 * The anti-flash script is text that gets pasted into HTML heads, so its
 * output is checked the way one checks a paste: what strings went in, that
 * nothing hazardous came out, and that it does the right thing when actually
 * evaluated against a document and a store.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { antiFlashScript } from "../ts/bootstrap";

const IDS = ["charm", "matte", "ember", "paper"];
const KEY = "teletipo.demo";
const body = antiFlashScript({ storageKey: KEY, themes: IDS });

/** Run the emitted body with only the two globals it is allowed to touch. */
function evaluate(): void {
  new Function("document", "localStorage", body)(document, window.localStorage);
}

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("antiFlashScript", () => {
  it("embeds the storage key and every known id as JSON literals", () => {
    expect(body).toContain(JSON.stringify(KEY));
    for (const id of IDS) {
      // Each id appears inside the JSON array; the whole array is what the
      // generator splices in.
      expect(body).toContain(JSON.stringify(id));
    }
    expect(body).toContain(JSON.stringify(IDS));
  });

  it("carries no template-literal hazards", () => {
    // The body is built from a template literal and pasted into other
    // people's documents: a stray backtick or interpolation hole would be
    // invisible here and fatal there.
    expect(body).not.toContain("`");
    expect(body).not.toContain("${");
  });

  it("applies a stored id that is still valid", () => {
    localStorage.setItem(KEY, "ember");

    evaluate();

    expect(document.documentElement.dataset.theme).toBe("ember");
  });

  it("leaves the attribute unset for an invalid stored id", () => {
    localStorage.setItem(KEY, "gruvbox");

    evaluate();

    expect(document.documentElement.dataset.theme).toBeUndefined();
    // The stale entry is not the script's business to clean up.
    expect(localStorage.getItem(KEY)).toBe("gruvbox");
  });

  it("survives storage throwing (private browsing)", () => {
    const hostile = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(() =>
      new Function("document", "localStorage", body)(
        document,
        hostile as unknown as Storage,
      ),
    ).not.toThrow();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
