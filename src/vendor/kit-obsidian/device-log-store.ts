// vendored from obsidian-kit@0.161.0, src/obsidian/device-log-store.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Protokoll im Vault: eine `.jsonl` je Gerät und Monat, seriell geschrieben. Herkunft: App `filename-sanitizer` `obsidian/log-store.ts` (gehoben Welle 48, D20).
// Unterschiede zur Vorlage, je mit Grund: (1) Datensatz und Prüfung sind injiziert (`accept`, `time`) statt des Sanitizer-Typs; (2) ein Ordner, der aus dem Vault hinauszeigt, wird nie beschrieben;
// (3) Fehler der Vorlage: stand der Ordner auf „“ (Vault-Wurzel), räumte `rotate` jede fremde Datei `*-JJJJ-MM.jsonl` in der Wurzel weg. Hier räumt `rotate` nur in einem eigenen Ordner.
// (4) Fehler der Vorlage: nach einem abgebrochenen Schreiben ohne Zeilenende klebte die nächste Zeile an die halbe, beide waren verloren. Hier beginnt sie auf eigener Zeile.
// Fehler brechen nie den Aufrufer ab: `write` meldet `false`, alles geht an `onError`.
import type { App } from "obsidian";
import { deviceLogFileName, expiredDeviceLogFiles } from "../kit/device-log-names";
import { joinVaultPath, normalizeVaultDir } from "../kit/vault-path";
import { ensureDir } from "../kit/ensure-dir";
import { appendJsonl, parseJsonl } from "../kit/jsonl";
import { checkRelPath } from "../kit/rel-path";

export interface DeviceLogStoreOptions<T> {
  /** Vault-relativer Ordner; „“ schreibt in die Wurzel, dann räumt `rotate` nichts. */
  folder: () => string;
  deviceName: () => string;
  /** Monate, die `rotate` behält; 0 behält alles. */
  keepMonths: () => number;
  /** Prüft eine gelesene Zeile; `undefined` überspringt sie (fremd, kaputt, andere Schema-Version). */
  accept: (value: unknown) => T | undefined;
  /** Zeitpunkt eines Datensatzes, für die Reihenfolge von `read`. */
  time: (entry: T) => number;
  onError?: (error: unknown) => void;
}

export interface DeviceLogStore<T> {
  pathFor(time: number): string;
  /** Hängt eine Zeile an die Monatsdatei von `time`. `false`: nicht geschrieben. */
  write(record: Record<string, unknown>, time: number): Promise<boolean>;
  /** Die neuesten `limit` Datensätze aller Geräte. `strict`: ein Lesefehler wirft, statt `[]` zu liefern. */
  read(limit: number, strict?: boolean): Promise<T[]>;
  /** Löscht abgelaufene Monatsdateien (endgültig, nicht in den Papierkorb), aber nur solche, deren erste Zeile `accept` besteht; fremde, leere und unlesbare bleiben. */
  rotate(now: number): Promise<void>;
}

export function createDeviceLogStore<T>(app: App, o: DeviceLogStoreOptions<T>): DeviceLogStore<T> {
  const adapter = app.vault.adapter;
  let tail: Promise<void> = Promise.resolve();
  /** Dateien, deren Ende in dieser Sitzung mit Zeilenumbruch stand oder gebracht wurde. */
  const sealed = new Set<string>();
  const sealTail = async (path: string): Promise<void> => {
    if (sealed.has(path) || !(await adapter.exists(path))) return;
    const text = await adapter.read(path);
    if (text !== "" && !text.endsWith("\n")) await adapter.append(path, "\n");
  };
  const folder = (): string => {
    const dir = normalizeVaultDir(o.folder());
    if (dir !== "" && !checkRelPath(dir).ok) throw new Error(`log folder is not inside the vault: ${dir}`);
    return dir;
  };
  const pathFor = (time: number): string => joinVaultPath(normalizeVaultDir(o.folder()), deviceLogFileName(o.deviceName(), time));

  return {
    pathFor,

    write(record, time) {
      const written = tail.then(async () => {
        const dir = folder();
        if (dir) await ensureDir(adapter, dir);
        const path = pathFor(time);
        try {
          await sealTail(path);
          await appendJsonl(adapter, path, [record]);
          sealed.add(path);
        } catch (e) {
          sealed.delete(path);
          throw e;
        }
      }).then(() => true, (e: unknown) => { o.onError?.(e); return false; });
      tail = written.then(() => undefined);
      return written;
    },

    async read(limit, strict = false) {
      await tail;
      try {
        const dir = folder();
        if (!(await adapter.exists(dir))) return [];
        const out: T[] = [];
        for (const file of (await adapter.list(dir)).files.filter((f) => f.endsWith(".jsonl"))) {
          out.push(...parseJsonl(await adapter.read(file), { accept: o.accept }).rows);
        }
        return out.sort((a, b) => o.time(b) - o.time(a)).slice(0, limit);
      } catch (e) { o.onError?.(e); if (strict) throw e; return []; }
    },

    async rotate(now) {
      try {
        const dir = folder();
        if (dir === "" || !(await adapter.exists(dir))) return;
        const byName = new Map((await adapter.list(dir)).files.map((f) => [f.slice(f.lastIndexOf("/") + 1), f]));
        for (const name of expiredDeviceLogFiles([...byName.keys()], now, o.keepMonths())) {
          const file = byName.get(name)!;
          try {
            // Der Name allein beweist nicht, dass die Datei ein Protokoll ist: `trip-2020-01.jsonl` kann dem Nutzer gehören.
            const [first = ""] = (await adapter.read(file)).split("\n", 1);
            if (parseJsonl(first, { accept: o.accept }).rows.length > 0) await adapter.remove(file);
          } catch (e) { o.onError?.(e); }
        }
      } catch (e) { o.onError?.(e); }
    },
  };
}
