// vendored from obsidian-kit@0.126.0, src/apps/filename-sanitizer/obsidian/device.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Platform } from "obsidian";
import type { App } from "obsidian";
import type { DeviceState } from "./engine";
import type { CollapsibleStorage } from "../../../kit-obsidian/collapsible";
import { createDeviceStore, deviceFlag } from "../../../kit-obsidian/device-store";

/** Schlüssel `filename-sanitizer-<name>` (Trenner `-`, Kit-Vorgabe): genau die Schlüssel, unter denen die Werte seit 0.1.0 auf den Geräten liegen. */
const PLUGIN_ID = "filename-sanitizer";

const isString = (v: unknown): v is string => typeof v === "string";

/** Geräteeigene Werte: nur im lokalen Speicher von Obsidian, nie in `data.json` (sie wird mitsynchronisiert). Lesen und Schreiben fangen Würfe (obsidian-kit `device-store`). */
export function createDeviceState(app: App, random: () => number = Math.random): DeviceState & { setRepairs(on: boolean): void; setName(name: string): void; ensureName(): void } {
  const store = createDeviceStore(app, PLUGIN_ID);
  const suffix = (): string => Math.floor(random() * 0x10000).toString(16).padStart(4, "0");
  // Als Text gespeichert (`deviceFlag`): Obsidian verwirft `false` beim Speichern (gemessen 1.15.1), „aus“ ginge verloren und der Vorgabewert (am Desktop „an“) käme zurück.
  const repairs = store.value("repairs", deviceFlag(() => !Platform.isMobile));
  const name = store.value<string>("name", {
    fallback: () => `${Platform.isMobile ? "Mobile" : "Desktop"}-${suffix()}`,
    parse: (v) => (isString(v) && v.trim() !== "" ? v : undefined),
    persistFallback: true,
  });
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
    // Geleert wird sofort neu vergeben: sonst schriebe der nächste, der den Namen nur liest.
    setName: (value) => { if (value.trim() === "") { name.clear(); name.get(); } else name.set(value.trim()); },
  };
}

/** Auf- und Zuklappzustand der Einstellungsgruppen: eine Eigenschaft dieses Geräts und dieser Ansicht, darum im lokalen Speicher und nicht in `data.json`.
 *  Als Text gespeichert (`closed`/`open`), nicht als Boolean: ein `false` ließe sich von „nichts gespeichert“ nicht sicher unterscheiden. */
export function createFoldStorage(app: App): CollapsibleStorage {
  const store = createDeviceStore(app, PLUGIN_ID);
  const fold = (key: string) => store.value<boolean>(`fold-${key}`, {
    fallback: false,
    parse: (v) => (v === "closed" ? true : v === "open" ? false : undefined),
    store: (collapsed) => (collapsed ? "closed" : "open"),
  });
  return {
    getCollapsed: (key) => { const r = fold(key).read(); return r.state === "stored" ? r.value : undefined; },
    setCollapsed: (key, collapsed) => { fold(key).set(collapsed); },
  };
}
