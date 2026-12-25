// vendored from obsidian-kit@0.171.0, src/apps/filename-sanitizer/core/log-view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { LogEvent, LogInput } from "./log-entry";
import { isInFolder } from "../../../kit/folder-scope";
import { normalizeVaultDir } from "../../../kit/vault-path";

export interface LogRow {
  key: string;
  time: number;
  event: LogEvent;
  oldPath: string;
  newPath?: string;
  device: string;
  caller?: string;
  rules: string[];
  trigger: string;
  message?: string;
}

export interface LogFilter { device?: string; folder?: string; event?: LogEvent }

const inFolder = (path: string | undefined, folder: string): boolean => path !== undefined && isInFolder(path, folder);

/** Protokollzeilen, neueste zuerst, nach Gerät, Ordner (alter oder neuer Pfad liegt darin) und Ereignis gefiltert. */
export function logRows(entries: readonly LogInput[], filter: LogFilter): LogRow[] {
  const folder = normalizeVaultDir(filter.folder?.trim());
  return entries
    .filter((e) => (filter.device === undefined || e.device === filter.device) && (filter.event === undefined || e.event === filter.event) && (folder === "" || inFolder(e.oldPath, folder) || inFolder(e.newPath, folder)))
    .map((e, i) => ({ key: `${e.time}-${i}`, time: e.time, event: e.event, oldPath: e.oldPath, newPath: e.newPath, device: e.device, caller: e.caller, rules: e.rules, trigger: e.trigger, message: e.message }))
    .sort((a, b) => b.time - a.time);
}

/** Was in den Auswahllisten stehen kann: nur Geräte und Ereignisse, die im Protokoll vorkommen. */
export function logFilterOptions(entries: readonly LogInput[]): { devices: string[]; events: LogEvent[] } {
  return { devices: [...new Set(entries.map((e) => e.device))].sort((a, b) => a.localeCompare(b)), events: [...new Set(entries.map((e) => e.event))].sort() };
}
