// vendored from obsidian-kit@0.171.0, src/apps/filename-sanitizer/obsidian/log-store.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { App } from "obsidian";
import { createDeviceLogStore } from "../../../kit-obsidian/device-log-store";
import { parseLogObject } from "../core/log-entry";
import type { SanitizerSettings } from "../core/settings";
import type { LogStore } from "./engine";

/** Protokoll im Vault (Kit `device-log-store`) mit Datensatz und Einstellungen des Sanitizers. */
export function createLogStore(app: App, deps: { settings: () => SanitizerSettings; deviceName: () => string; onError?: (e: unknown) => void }): LogStore {
  return createDeviceLogStore(app, {
    folder: () => deps.settings().logFolder,
    deviceName: deps.deviceName,
    keepMonths: () => deps.settings().logKeepMonths,
    accept: (v) => parseLogObject(v) ?? undefined,
    time: (entry) => entry.time,
    onError: (e) => deps.onError?.(e),
  });
}
