import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findVendoredCss, missingKitCss } from "./vendor/kit/kit-css";

describe("Kit-CSS", () => {
  it("jede gevendorte *_CSS-Konstante (Kit-Bausteine und FILENAME_SANITIZER_CSS) steht wortgleich in styles.css", () => {
    expect(findVendoredCss("src/vendor").map((v) => v.name)).toContain("FILENAME_SANITIZER_CSS");
    expect(missingKitCss("src/vendor", readFileSync("styles.css", "utf8"))).toEqual([]);
  });
});
