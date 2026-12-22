// vendored from obsidian-kit@0.161.0, src/apps/filename-sanitizer/obsidian/device.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Platform } from "obsidian";
import type { App } from "obsidian";
import type { DeviceState } from "./engine";
import { createDeviceStore, deviceFlag, deviceName } from "../../../kit-obsidian/device-store";

/** Schlüssel `filename-sanitizer-<name>` (Trenner `-`, Kit-Vorgabe): genau die Schlüssel, unter denen die Werte seit 0.1.0 auf den Geräten liegen. */
const PLUGIN_ID = "filename-sanitizer";

const isString = (v: unknown): v is string => typeof v === "string";

/** Geräteeigene Werte: nur im lokalen Speicher von Obsidian, nie in `data.json` (sie wird mitsynchronisiert). Lesen und Schreiben fangen Würfe (obsidian-kit `device-store`). */
export function createDeviceState(app: App): DeviceState & { setRepairs(on: boolean): void; setName(name: string): void; ensureName(): void } {
  const store = createDeviceStore(app, PLUGIN_ID);
  // Als Text gespeichert (`deviceFlag`): Obsidian verwirft `false` beim Speichern (gemessen 1.15.1), „aus“ ginge verloren und der Vorgabewert (am Desktop „an“) käme zurück.
  const repairs = store.value("repairs", deviceFlag(() => !Platform.isMobile));
  // Angeglichen an die Kit-Spec: Zufall aus `crypto`, und gespeicherter Name ohne Randleerzeichen; leer vergibt sofort neu.
  const name = store.value("name", deviceName());
  const snapshot = store.value<string[]>("snapshot", { fallback: [], parse: (v) => (Array.isArray(v) ? v.filter(isString) : undefined) });
  const policy = store.value<string | null>("policy", { fallback: null, parse: (v) => (isString(v) ? v : undefined) });
  return {
    get repairs(): boolean { return repairs.get(); },
    get name(): string { return name.get(); },
    snapshot: () => new Set(snapshot.get()),
    hasSnapshot: () => snapshot.read().state === "stored",
    saveSnapshot: (paths) => { snapshot.set([...paths]); },
    policyKey: () => policy.get(),
    savePolicyKey: (key) => { policy.set(key); },
    setRepairs: (on) => { repairs.set(on); },
    ensureName: () => { name.get(); },
    setName: (value) => { name.set(value); },
  };
}
