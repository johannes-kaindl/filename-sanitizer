// vendored from obsidian-kit@0.119.0, src/apps/filename-sanitizer/core/decide.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { applyPolicy, checkSegment, numberedName, type FilenameHit, type FilenamePolicy } from "../../../kit/filename-policy";
import { matchIgnoreChain, parsePatterns, type ParsedPatterns } from "../../../kit/ignore";
import { joinVaultPath, vaultDirname } from "../../../kit/vault-path";
import type { SanitizerSettings } from "./settings";
import { baseName } from "../../../kit/rel-path";

/** `cli`: eine Reparatur oder Vorschau vom Obsidian-CLI; wie die Automatik fasst sie nichts an, wobei die Oberfläche erst fragt (nur `list` ist von Hand bestätigt). */
export type Trigger = "create" | "rename" | "modify" | "start" | "list" | "cli";
export type TargetState = "free" | "same-content" | "different" | "folder-exists";
export type ReviewReason = "mode" | "link-setting" | "legacy" | "repeat";
export type Decision =
  | { kind: "none" }
  | { kind: "exception" }
  /** `collisions`: so viele Namen waren schon vergeben, bevor die Nummer passte (nur gesetzt, wenn > 0). */
  | { kind: "rename"; target: string; hits: FilenameHit[]; collisions?: number }
  | { kind: "identical"; target: string }
  | { kind: "review"; reason: ReviewReason; hits: FilenameHit[] };

/** Obergrenze der Nummern-Suche; danach landet der Eintrag in der Prüfliste statt in einer Endlosschleife. */
const MAX_NUMBER = 999;

let cachedText: string | null = null;
let cachedRules: ParsedPatterns = { rules: [], invalid: [] };
function rulesFor(patterns: string): ParsedPatterns {
  if (patterns !== cachedText) { cachedRules = parsePatterns(patterns); cachedText = patterns; }
  return cachedRules;
}

export function targetFor(path: string, name: string): string {
  return joinVaultPath(vaultDirname(path), name);
}


export function decide(input: {
  path: string; isFolder: boolean; settings: SanitizerSettings; linkAuto: boolean; inSnapshot: boolean;
  repeatBlocked: boolean; trigger: Trigger; targetState: (target: string) => TargetState;
}): Decision {
  const { path, isFolder, settings, trigger } = input;
  const kind = isFolder ? "folder" : "file";
  const name = baseName(path);
  const hits = checkSegment(name, settings.policy, kind);
  if (hits.length === 0) return { kind: "none" };
  if (matchIgnoreChain(rulesFor(settings.exceptions).rules, path) !== null) return { kind: "exception" };

  const review = (reason: ReviewReason): Decision => ({ kind: "review", reason, hits });
  const manual = trigger === "list";
  if (input.inSnapshot && !manual) return review("legacy");
  if (settings.mode === "review" && !manual) return review("mode");
  if (input.repeatBlocked && !manual) return review("repeat");
  if (!input.linkAuto) return review("link-setting");

  const fixed = applyPolicy(name, settings.policy, kind).name;
  for (let n = 1; n <= MAX_NUMBER; n++) {
    const target = targetFor(path, numberedName(fixed, kind, n));
    const state = input.targetState(target);
    if (state === "free") return n > 1 ? { kind: "rename", target, hits, collisions: n - 1 } : { kind: "rename", target, hits };
    if (state === "same-content" && !isFolder) return { kind: "identical", target };
  }
  return review("repeat");
}

/** Ordner vor ihrem Inhalt: flach vor tief, bei gleicher Tiefe Ordner vor Dateien. Stabil. */
export function orderForRepair<T extends { path: string; isFolder: boolean }>(items: T[]): T[] {
  const depth = (p: string): number => p.split("/").length;
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => depth(a.item.path) - depth(b.item.path) || Number(b.item.isFolder) - Number(a.item.isFolder) || a.i - b.i)
    .map((x) => x.item);
}

/** Pfade mit einem Fund beim ersten Start eines Geräts: dieser Altbestand wird nie ungefragt umbenannt. */
export function initialSnapshot(paths: { path: string; isFolder: boolean }[], policy: FilenamePolicy): string[] {
  return paths.filter((p) => checkSegment(baseName(p.path), policy, p.isFolder ? "folder" : "file").length > 0).map((p) => p.path);
}
