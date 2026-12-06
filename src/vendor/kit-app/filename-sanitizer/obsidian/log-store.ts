// vendored from obsidian-kit@0.136.0, src/apps/filename-sanitizer/obsidian/log-store.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { App } from "obsidian";
import { expiredLogFiles, logFileName, parseLogObject, type LogInput } from "../core/log-entry";
import { appendJsonl, parseJsonl } from "../../../kit/jsonl";
import type { SanitizerSettings } from "../core/settings";
import { joinVaultPath, normalizeVaultDir } from "../../../kit/vault-path";
import type { LogStore } from "./engine";
import { ensureDir } from "../../../kit/ensure-dir";

/** Protokoll im Vault: eine `.jsonl` je Gerät und Monat. Fehler hier brechen nie eine Reparatur ab. */
export function createLogStore(app: App, deps: { settings: () => SanitizerSettings; deviceName: () => string; onError?: (e: unknown) => void }): LogStore {
  const adapter = app.vault.adapter;
  let tail: Promise<void> = Promise.resolve();
  const folder = (): string => normalizeVaultDir(deps.settings().logFolder);

  const ensureFolder = (dir: string): Promise<void> => ensureDir(adapter, dir);
  const pathFor = (time: number): string => joinVaultPath(folder(), logFileName(deps.deviceName(), time));

  return {
    pathFor,

    write(entry, time) {
      const dir = folder();
      const path = pathFor(time);
      const written = tail.then(async () => {
        if (dir) await ensureFolder(dir);
        await appendJsonl(adapter, path, [entry]);
      }).then(() => true, (e: unknown) => { deps.onError?.(e); return false; });
      tail = written.then(() => undefined);
      return written;
    },

    async read(limit, strict = false) {
      await tail;
      const dir = folder();
      try {
        if (!(await adapter.exists(dir))) return [];
        const listing = await adapter.list(dir);
        const out: LogInput[] = [];
        for (const file of listing.files.filter((f) => f.endsWith(".jsonl"))) {
          // Kaputte, abgeschnittene und fremde Zeilen überspringt die Ansicht; ein Protokoll mit einer kaputten Zeile bleibt lesbar.
          out.push(...parseJsonl(await adapter.read(file), { accept: (v) => parseLogObject(v) ?? undefined }).rows);
        }
        return out.sort((a, b) => b.time - a.time).slice(0, limit);
      } catch (e) { deps.onError?.(e); if (strict) throw e; return []; }
    },

    async rotate(now) {
      const dir = folder();
      try {
        if (!(await adapter.exists(dir))) return;
        const listing = await adapter.list(dir);
        const byName = new Map(listing.files.map((f) => [f.slice(f.lastIndexOf("/") + 1), f]));
        for (const name of expiredLogFiles([...byName.keys()], now, deps.settings().logKeepMonths)) await adapter.remove(byName.get(name)!);
      } catch (e) { deps.onError?.(e); }
    },
  };
}
