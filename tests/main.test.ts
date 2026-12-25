import { afterEach, describe, expect, it, vi } from "vitest";
import FilenameSanitizerPlugin from "../src/main";
import { isFilenameSanitizerApi } from "../src/vendor/kit/filename-sanitizer-source";
import { validateCliStatus } from "../src/vendor/kit/cli-contract";
import { runCli } from "./vendor/kit/obsidian-mock";

describe("FilenameSanitizerPlugin (Verdrahtung)", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("mounts the kit app on load: api v1, both commands, setting tab; unload detaches", async () => {
    // Ab obsidian-kit 0.171.0 wartet der Schutz der Einstellungen über `window.setTimeout` auf das eigene Speichern; im Node-Test gibt es kein `window`.
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    const store = new Map<string, unknown>();
    const app = {
      vault: { adapter: { exists: () => Promise.resolve(false) }, on: () => ({}), offref: () => {}, getAllLoadedFiles: () => [] },
      workspace: { onLayoutReady: () => {} },
      loadLocalStorage: (k: string) => store.get(k) ?? null,
      saveLocalStorage: (k: string, v: unknown) => { store.set(k, v); },
    };
    const Ctor = FilenameSanitizerPlugin as unknown as new (app: unknown, manifest: unknown) => FilenameSanitizerPlugin;
    const plugin = new Ctor(app, { id: "filename-sanitizer", name: "Filename Sanitizer", version: "0.0.0" });
    await plugin.onload();
    expect(isFilenameSanitizerApi(plugin.api)).toBe(true);
    expect(plugin.api.sanitizeName("a: b.md", { caller: "t" })).toMatchObject({ name: "a — b.md" });
    expect((plugin as unknown as { commands: { id: string }[] }).commands.map((c) => c.id)).toEqual(["open-review-and-log", "check-file-names"]);
    expect((plugin as unknown as { settingTabs: unknown[] }).settingTabs).toHaveLength(1);
    expect(plugin.controller.settings.mode).toBe("auto");
    expect(plugin.controller.cli.defects).toEqual([]);
    expect(plugin.controller.cli.commands).toEqual(["status", "check", "repair", "review-list", "log", "name", "check-name"].map((a) => `filename-sanitizer:${a}`));
    expect(validateCliStatus(JSON.parse(await runCli(plugin, "filename-sanitizer:status", { format: "json" })))).toEqual([]);
    (plugin as unknown as { registered: (() => unknown)[] }).registered.forEach((cb) => cb());
  });
});
