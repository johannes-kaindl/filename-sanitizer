// vendored from obsidian-kit@0.171.0, src/apps/filename-sanitizer/core/settings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { DEFAULT_FILENAME_POLICY, checkFolderPath, validatePolicy, type FilenamePolicy, type ReplaceableRule } from "../../../kit/filename-policy";
import { stringOr } from "../../../kit/read-value";
import { SETTINGS_LAYOUTS, type SettingsLayout } from "../../../kit/shared-settings";
import { DEFAULT_QUIET_MS } from "./constants";
import { arrayOf, check, isPlainObject, oneOf, validateSettings } from "../../../kit/settings_schema";

export type RepairMode = "auto" | "review";

export interface LogFields { origin: boolean; effect: boolean; environment: boolean; frontmatter: boolean; content: boolean }

export interface SanitizerSettings {
  mode: RepairMode;
  showNotice: boolean;
  aliasOldName: boolean;
  /** Pfadmuster in .gitignore-Art, Zeilen getrennt. */
  exceptions: string;
  policy: FilenamePolicy;
  quietMs: number;
  logFolder: string;
  /** 0 = unbegrenzt. */
  logKeepMonths: number;
  logFields: LogFields;
  logFrontmatterKeys: string[];
  /** Anzahl Zeichen des Dateitexts, wenn `logFields.content` an ist. */
  logContentChars: number;
  /** Aufbau der Einstellungsseite (Kit `settings-overview`); ein gemeinsamer Wert des Settings Assistant geht vor. */
  settingsLayout: SettingsLayout;
}

export const DEFAULT_SETTINGS: SanitizerSettings = {
  mode: "auto",
  showNotice: true,
  aliasOldName: true,
  exceptions: "",
  policy: DEFAULT_FILENAME_POLICY,
  quietMs: DEFAULT_QUIET_MS,
  logFolder: "Filename Sanitizer/Log",
  logKeepMonths: 12,
  logFields: { origin: true, effect: true, environment: true, frontmatter: true, content: false },
  logFrontmatterKeys: ["agent", "model", "session_id", "created_by", "source"],
  logContentChars: 200,
  settingsLayout: "jump",
};

/** Zulässige Bereiche der Zahlenfelder (Grenzen inklusive). Ruhezeit 0 hieße: keine Ruhezeit, und ein Sync-Schreiber würde mitten im Schreiben umbenannt. */
export const NUMBER_LIMITS = {
  quietMs: { min: 1, max: 600000 },
  /** 0 = unbegrenzt. */
  logKeepMonths: { min: 0, max: 1200 },
  logContentChars: { min: 0, max: 2000 },
} as const;
export type NumberKey = keyof typeof NUMBER_LIMITS;

/** Ganzzahl im Bereich ihres Felds, sonst die Vorgabe. */
const inLimits = (key: NumberKey) => check<number>((x) => typeof x === "number" && Number.isInteger(x) && x >= NUMBER_LIMITS[key].min && x <= NUMBER_LIMITS[key].max);

/** Eine Zahl aus einem Textfeld: nur Ziffern, und innerhalb des Bereichs ihres Felds. */
export function checkNumber(key: NumberKey, raw: string): { ok: true; value: number } | { ok: false } {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return { ok: false };
  const value = Number(text);
  const { min, max } = NUMBER_LIMITS[key];
  return Number.isSafeInteger(value) && value >= min && value <= max ? { ok: true, value } : { ok: false };
}

function loadPolicy(raw: unknown): FilenamePolicy {
  const r = isPlainObject(raw) ? raw : {};
  const rr = isPlainObject(r.replacements) ? r.replacements : {};
  const replacements = { ...DEFAULT_FILENAME_POLICY.replacements } as Record<ReplaceableRule, string>;
  for (const k of Object.keys(replacements) as ReplaceableRule[]) if (typeof rr[k] === "string") replacements[k] = rr[k];
  let policy: FilenamePolicy = {
    replacements,
    extraChars: stringOr(r.extraChars, ""),
    extraReplacement: stringOr(r.extraReplacement, ""),
    maxBytes: typeof r.maxBytes === "number" ? r.maxBytes : 0,
  };
  for (let round = 0; round < 3; round++) {
    const problems = validatePolicy(policy);
    if (problems.length === 0) return policy;
    const fixed = { ...policy.replacements } as Record<ReplaceableRule, string>;
    let { extraReplacement, maxBytes } = policy;
    for (const p of problems) {
      if (p.field === "maxBytes") maxBytes = 0;
      else if (p.field === "extraReplacement") extraReplacement = "";
      else fixed[p.field] = DEFAULT_FILENAME_POLICY.replacements[p.field];
    }
    // Ein Zusatzzeichen, das eine Vorgabe-Ersetzung selbst enthält, ließe sich nicht beheben: es entfällt.
    policy = { replacements: fixed, extraChars: round === 1 ? "" : policy.extraChars, extraReplacement, maxBytes };
  }
  return DEFAULT_FILENAME_POLICY;
}

/** Liest gespeicherte Einstellungen Feld für Feld (code-kit `validateSettings`); ungültige Werte fallen einzeln auf die Vorgabe zurück. Zahlen außerhalb
 *  ihres Bereichs fallen zurück statt geklemmt zu werden (eine Ruhezeit 0 hieße: keine Ruhezeit). Der Protokollordner hängt an der Richtlinie und wird
 *  danach geprüft. */
export function loadSettings(raw: unknown): SanitizerSettings {
  const d = DEFAULT_SETTINGS;
  const s = validateSettings(d, raw, {
    mode: oneOf(["review", "auto"]),
    policy: (v) => loadPolicy(v),
    quietMs: inLimits("quietMs"),
    logKeepMonths: inLimits("logKeepMonths"),
    logFields: (v, fallback) => validateSettings(fallback, v),
    logFrontmatterKeys: arrayOf((k) => typeof k === "string"),
    logContentChars: inLimits("logContentChars"),
    settingsLayout: oneOf(SETTINGS_LAYOUTS),
  });
  const r: Record<string, unknown> = isPlainObject(raw) ? raw : {};
  const checked = typeof r.logFolder === "string" ? checkFolderPath(r.logFolder, s.policy) : null;
  return { ...s, logFolder: checked?.ok ? checked.folder : d.logFolder };
}

export type PolicyField = ReplaceableRule | "extraReplacement" | "maxBytes" | "extraChars";

/** Setzt ein Richtlinien-Feld, wenn die Richtlinie danach gültig bleibt; sonst nennt es die Zeichen, die sie ablehnt. */
export function trySetPolicy(policy: FilenamePolicy, field: PolicyField, value: string | number): { ok: true; policy: FilenamePolicy } | { ok: false; badChars: string } {
  const replacements = { ...policy.replacements } as Record<ReplaceableRule, string>;
  let { maxBytes, extraChars, extraReplacement } = policy;
  if (field === "maxBytes") maxBytes = typeof value === "number" ? value : Number.NaN;
  else if (field === "extraChars") extraChars = String(value);
  else if (field === "extraReplacement") extraReplacement = String(value);
  else replacements[field] = String(value);
  const next: FilenamePolicy = { replacements, extraChars, extraReplacement, maxBytes };
  const problems = validatePolicy(next);
  if (problems.length === 0) return { ok: true, policy: next };
  const own = problems.find((p) => p.field === field) ?? problems[0];
  return { ok: false, badChars: own?.badChars ?? "" };
}
