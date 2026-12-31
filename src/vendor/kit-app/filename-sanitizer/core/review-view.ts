// vendored from obsidian-kit@0.174.0, src/apps/filename-sanitizer/core/review-view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { ReviewChange } from "../../../kit-obsidian/review-list";
import { t } from "../../../kit/i18n";
import { affixDiffSegments } from "../../../kit/word-diff";
import { orderForRepair } from "./decide";
import type { ReviewEntry } from "./review-entry";
import { baseName } from "../../../kit/rel-path";
import { vaultDirname } from "../../../kit/vault-path";

// The card names the folder; the vault root has no name of its own, so it shows as "/".
const dirOf = (p: string): string => vaultDirname(p) || "/";

/** Karten der Prüfliste: Haken = `accepted`, kein Haken = `rejected` (bleibt gelistet). Dubletten tragen nie einen Haken.
 *  `linkAuto`: Zieht Obsidian Links inzwischen nach, wartet ein Eintrag mit dem Grund `link-setting` nur noch auf das OK. */
export function reviewItems(entries: readonly ReviewEntry[], ticks: ReadonlySet<string>, linkAuto = false): ReviewChange[] {
  return entries.map((entry) => ({
    kind: "change",
    id: entry.path,
    author: t(`review.reason.${linkAuto && entry.reason === "link-setting" ? "mode" : entry.reason}`),
    when: dirOf(entry.path),
    changeKind: "substitution",
    segments: affixDiffSegments(baseName(entry.path), baseName(entry.target)),
    decision: entry.reason !== "identical" && ticks.has(entry.path) ? "accepted" : "rejected",
  }));
}

export type ApplyGate = { ok: true; paths: string[] } | { ok: false; why: "device-off" | "link-setting" | "stalled" | "nothing" };

/** Darf „Umbenennen“ auslösen? Gesperrt, wenn das Gerät nicht repariert, Obsidian Links nicht nachzieht oder ein angehakter Eintrag an einer festgefahrenen Automatik hängt.
 *  Die Link-Einstellung zählt, wie sie jetzt steht, nicht der Grund am Eintrag: Er stammt vom letzten Prüflauf. */
export function applyGate(entries: readonly ReviewEntry[], ticks: ReadonlySet<string>, env: { deviceRepairs: boolean; linkAuto: boolean }): ApplyGate {
  if (!env.deviceRepairs) return { ok: false, why: "device-off" };
  const ticked = entries.filter((e) => ticks.has(e.path) && e.reason !== "identical");
  if (!env.linkAuto && ticked.length > 0) return { ok: false, why: "link-setting" };
  if (ticked.some((e) => e.reason === "stalled")) return { ok: false, why: "stalled" };
  if (ticked.length === 0) return { ok: false, why: "nothing" };
  return { ok: true, paths: orderForRepair(ticked).map((e) => e.path) };
}
