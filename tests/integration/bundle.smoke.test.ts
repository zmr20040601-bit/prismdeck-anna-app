import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Anna App manifest & static SPA bundle integrity", () => {
  const root = path.resolve(__dirname, "../..");

  it("manifest.json conforms to Schema 4 pure Host API contract", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, "manifest.json"), "utf-8"),
    );
    expect(manifest.schema).toBe(4);
    expect(manifest.required_executas).toEqual([]);
    expect(manifest.optional_executas).toEqual([]);
    expect(manifest.ui.bundle.format).toBe("static-spa");
    expect(manifest.ui.bundle.entry).toBe("index.html");
    expect(manifest.ui.host_api.share).toBe(true);
    expect(manifest.ui.browser_permissions).toContain("fullscreen");
    expect(manifest.ui.csp_overrides["img-src"]).toContain("https:");
    expect(manifest.ui.csp_overrides["connect-src"]).toContain("https:");
    expect(manifest.ui.form_factors).toEqual(["desktop"]);
  });

  it("fixtures/mock-llm.jsonl contains valid JSONL lines for zero-CU local harness", () => {
    const lines = fs
      .readFileSync(path.join(root, "fixtures/mock-llm.jsonl"), "utf-8")
      .trim()
      .split("\n");
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const line of lines) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
  });
});
