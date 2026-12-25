// vendored from obsidian-kit@0.171.0, src/pure/device-log-names.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Dateinamen eines Protokolls je Gerät und Monat (`<Gerät>-<JJJJ>-<MM>.jsonl`) und welche davon abgelaufen sind. Kein obsidian-Import.
// Herkunft: App `filename-sanitizer` `core/log-entry.ts` (`logFileName`, `expiredLogFiles`; gehoben Welle 48, D20). Gegenstück für Tagesdateien: code-kit `rotation` (`planRotation`).
import { applyPolicy, DEFAULT_FILENAME_POLICY } from "./filename-policy";
import { localYearMonth } from "./local-stamp";

/** `<Gerät>-<JJJJ>-<MM>.jsonl` (lokaler Monat); der Gerätename läuft durch die Dateinamen-Richtlinie, damit die Datei selbst zulässig ist. */
export function deviceLogFileName(device: string, time: number): string {
  const safe = applyPolicy(device.trim() || "device", DEFAULT_FILENAME_POLICY, "folder").name.replace(/\.+$/, "") || "device";
  return `${safe}-${localYearMonth(new Date(time))}.jsonl`;
}

/** Protokolldateien, deren Monat mehr als `keepMonths` zurückliegt (alle Geräte); 0 oder weniger behält alles, fremde Namen bleiben. */
export function expiredDeviceLogFiles(names: readonly string[], now: number, keepMonths: number): string[] {
  if (keepMonths <= 0) return [];
  const d = new Date(now);
  const current = d.getFullYear() * 12 + d.getMonth();
  return names.filter((n) => {
    const m = /^.+-(\d{4})-(\d{2})\.jsonl$/.exec(n);
    if (!m) return false;
    const month = Number(m[2]);
    if (month < 1 || month > 12) return false;
    return current - (Number(m[1]) * 12 + month - 1) > keepMonths;
  });
}
