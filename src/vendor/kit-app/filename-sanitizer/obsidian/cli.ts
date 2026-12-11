// vendored from obsidian-kit@0.149.0, src/apps/filename-sanitizer/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Die Befehle des Plugins am Obsidian-CLI (Vertrag: code-kit `cli-contract`, Anmeldung: obsidian-kit `cli-actions`). Jede Aktion übersetzt nur: Plan und
 *  Reparatur rechnet der Motor, die Entscheidung je Name ist dieselbe `decide` wie in der Oberfläche. Die Texte sind Englisch und laufen nicht über die
 *  Sprachtexte des Plugins. */
import type { Plugin } from "obsidian";
import { cliInScope, cliTargetLabel, registerCliActions, type CliAction, type CliCall, type CliRegistration, type CliTarget } from "../../../kit-obsidian/cli-actions";
import { CliActionError, cliChoiceParam, cliNumberParam, cliStateText, type CliOutcome, type CliParamSpec } from "../../../kit/cli-contract";
import { createApi } from "../core/api";
import { LOG_EVENTS, type LogEvent } from "../core/log-entry";
import { logRows } from "../core/log-view";
import type { PlanCase, RepairPlan, RepairReport } from "../core/plan";
import type { ReviewEntry } from "../core/review-entry";
import type { SanitizerController } from "./controller";

const DEFAULT_LIMIT = 50;

const LIMIT: CliParamSpec = { name: "limit", value: "<n>", description: `At most this many entries (default ${DEFAULT_LIMIT}).` };

const NAME: CliParamSpec = { name: "name", value: "<title>", description: "The name to judge: one file or folder name, not a path (a slash in it counts as a forbidden character).", required: true };
const KINDS = ["file", "folder"] as const;
const KIND: CliParamSpec = { name: "kind", value: "<file|folder>", description: "file (the default) keeps the extension as it is; folder judges the whole name." };

const REASONS: Record<ReviewEntry["reason"], string> = {
  legacy: "the name was there before the plugin took stock of the vault",
  mode: "the plugin is set to confirm first, or this device does not repair",
  "link-setting": "Obsidian's \"Automatically update internal links\" is off",
  repeat: "the name keeps coming back or no free name was found",
  identical: "a file with the same content already has the new name",
  stalled: "automatic repair is paused until Obsidian restarts",
};

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** `limit=` über den Zahlenhelfer des Vertrags (code-kit 0.101.0): fehlt er, gilt der Standard; alles außer einer ganzen Zahl ab 1 ist `usage`. */
const limitOf = (values: Readonly<Record<string, string>>): number => cliNumberParam(values, "limit", { fallback: DEFAULT_LIMIT, min: 1, whole: true });

function requireReady(host: SanitizerController): void {
  if (host.engine.ready()) return;
  throw new CliActionError("refused", "the plugin is not running over the vault yet (Obsidian is still loading, or the plugin is being unloaded)", "Try again in a moment.");
}

/** Der genannte Bereich; ohne Angabe der ganze Vault. */
function scopeOf(call: CliCall): { label: string; holds: (path: string) => boolean } {
  const target: CliTarget = call.target ?? { kind: "all" };
  return { label: cliTargetLabel(target), holds: (path) => cliInScope(target, path) };
}

const kindOf = (c: { isFolder: boolean }): "file" | "folder" => (c.isFolder ? "folder" : "file");
const reviewData = (c: PlanCase): { path: string; to: string; reason: PlanCase["reason"] } => ({ path: c.path, to: c.to, reason: c.reason });
const reviewLine = (c: PlanCase): string => `${c.path}: left for a review, ${c.reason ? REASONS[c.reason] : "unknown reason"} (proposed ${c.to})`;
const outsideLine = (path: string): string => `${path}: folder outside the scope, its name breaks the rules too and is left as it is`;
const renameLine = (r: { from: string; to: string }): string => `${r.from} -> ${r.to}`;

async function check(host: SanitizerController, call: CliCall): Promise<CliOutcome> {
  const limit = limitOf(call.values);
  requireReady(host);
  const scope = scopeOf(call);
  const plan = await host.engine.plan(scope.holds);
  const total = plan.cases.length;
  const renames = plan.cases.filter((c) => c.action === "rename").length;
  const shown = plan.cases.slice(0, limit);
  const excepted = plan.excepted > 0 ? ` ${count(plan.excepted, "more name is", "more names are")} excepted by the settings.` : "";
  const summary = total === 0
    ? `No name in ${scope.label} breaks the file name rules.${excepted}`
    : `${count(total, "name")} in ${scope.label} ${total === 1 ? "breaks" : "break"} the file name rules: ${renames} the plugin would rename, ${total - renames} for a review.${excepted}`;
  return {
    summary,
    effect: "none",
    details: [
      ...shown.map((c) => (c.action === "rename" ? renameLine({ from: c.path, to: c.to }) : reviewLine(c))),
      ...(total > shown.length ? [`${total - shown.length} more not shown (limit=${limit})`] : []),
      ...plan.outside.map(outsideLine),
    ],
    data: {
      scope: scope.label, total, would_rename: renames, would_review: total - renames, excepted: plan.excepted, truncated: total > shown.length,
      items: shown.map((c) => ({ path: c.path, to: c.to, kind: kindOf(c), action: c.action, ...(c.reason ? { reason: c.reason } : {}), rules: c.rules })),
      outside_scope: plan.outside,
    },
  };
}

interface Repaired {
  renamed: { from: string; to: string }[];
  held: PlanCase[];
  outside: string[];
  excepted: number;
  linkedFrom: number;
}

/** Was Probelauf und Lauf gleich berichten. */
function report(scopeLabel: string, r: Repaired, verb: "would be renamed" | "was renamed"): Pick<CliOutcome, "details" | "data" | "needsReview"> {
  const links = r.renamed.length === 0 ? [] : [`${count(r.linkedFrom, "note links", "notes link")} to what ${verb}; Obsidian updates those links`];
  return {
    details: [...r.renamed.map(renameLine), ...links, ...r.held.map(reviewLine), ...r.outside.map(outsideLine)],
    data: { scope: scopeLabel, renamed: r.renamed, review: r.held.map(reviewData), outside_scope: r.outside, excepted: r.excepted, linked_from: r.linkedFrom },
    // Nur was die App zur Prüfung vorlegt. Ein falsch benannter Ordner über dem Bereich ist kein Prüffall: Er steht in data.outside_scope.
    needsReview: r.held.map((c) => c.path),
  };
}

const left = (held: number): string => (held === 0 ? "" : `; ${count(held, "name is", "names are")} left for a review in the app`);

async function previewRepair(host: SanitizerController, call: CliCall): Promise<CliOutcome> {
  requireReady(host);
  const scope = scopeOf(call);
  const plan: RepairPlan = await host.engine.plan(scope.holds);
  const renames = plan.cases.filter((c) => c.action === "rename");
  const held = plan.cases.filter((c) => c.action === "review");
  const linked = new Set(plan.cases.flatMap((c) => c.linkedFrom));
  const body = report(scope.label, { renamed: renames.map((c) => ({ from: c.path, to: c.to })), held, outside: plan.outside, excepted: plan.excepted, linkedFrom: linked.size }, "would be renamed");
  if (renames.length > 0) {
    return { ...body, summary: `Would rename ${count(renames.length, "name")} in ${scope.label}${left(held.length)}.`, effect: "changed", paths: [...renames.map((c) => c.to), plan.logFile] };
  }
  const summary = held.length > 0
    ? `Nothing in ${scope.label} would be renamed without asking: ${count(held.length, "name needs", "names need")} a review in the app; a real run answers needs-review.`
    : `Nothing to rename in ${scope.label}.`;
  return { ...body, summary, effect: "unchanged" };
}

async function runRepair(host: SanitizerController, call: CliCall): Promise<CliOutcome> {
  requireReady(host);
  const scope = scopeOf(call);
  const r: RepairReport = await host.engine.repair(scope.holds);
  const body = report(scope.label, { renamed: r.renamed, held: r.held, outside: r.outside, excepted: r.excepted, linkedFrom: r.linkedFrom.length }, "was renamed");
  const paths = [...r.renamed.map((x) => x.to), ...r.uncertain, ...r.logFiles];
  const data = { ...body.data, ...(r.logFailed ? { log_failed: true } : {}) };
  const needsReview = body.needsReview ?? [];
  if (r.failed.length > 0) {
    throw new CliActionError(
      "failed",
      `${count(r.failed.length, "rename")} in ${scope.label} failed, ${r.renamed.length} done: ${r.failed[0]?.message ?? ""}`,
      "The log of the plugin names each failure.",
      { effect: r.timedOut || r.uncertain.length > 0 ? "unknown" : paths.length > 0 ? "changed" : "unchanged", paths, data: { ...data, failed: r.failed }, needsReview },
    );
  }
  if (r.renamed.length === 0 && r.held.length > 0) {
    const why = [...new Set(r.held.map((c) => (c.reason ? REASONS[c.reason] : "")))].filter(Boolean).join("; ");
    throw new CliActionError(
      "needs-review",
      `every name in ${scope.label} that could be repaired needs a review in the app (${r.held.length}): nothing was renamed`,
      `Open "Open file names" in the app, tab Review. Why: ${why}.`,
      { data, needsReview },
    );
  }
  const failedLog = r.logFailed ? " The log could not be written." : "";
  const summary = r.renamed.length > 0 ? `Renamed ${count(r.renamed.length, "name")} in ${scope.label}${left(r.held.length)}.${failedLog}` : `Nothing to rename in ${scope.label}.`;
  return { ...body, data, summary, effect: paths.length > 0 ? "changed" : "unchanged", paths };
}

function reviewList(host: SanitizerController, call: CliCall): CliOutcome {
  const limit = limitOf(call.values);
  requireReady(host);
  const entries = host.engine.pending();
  const shown = entries.slice(0, limit);
  const total = entries.length;
  return {
    summary: total === 0 ? "The review list of the plugin is empty." : `${count(total, "entry", "entries")} on the review list of the plugin; apply them in the app.`,
    effect: "none",
    details: [
      ...shown.map((e) => `${e.path} -> ${e.target} (${e.reason}: ${REASONS[e.reason]})`),
      ...(total > shown.length ? [`${total - shown.length} more not shown (limit=${limit})`] : []),
    ],
    data: { total, truncated: total > shown.length, items: shown.map((e) => ({ path: e.path, to: e.target, kind: kindOf(e), reason: e.reason, rules: [...new Set(e.hits.map((h) => h.rule))] })) },
  };
}

async function readLog(host: SanitizerController, call: CliCall): Promise<CliOutcome> {
  const limit = limitOf(call.values);
  const { device, event } = call.values;
  if (event !== undefined && !(LOG_EVENTS as readonly string[]).includes(event)) {
    throw new CliActionError("usage", `event "${event}" is not one of ${LOG_EVENTS.join(", ")}`);
  }
  // Erst filtern, dann kürzen: `read` liefert deshalb alles.
  const rows = logRows(await host.logStore.read(Number.MAX_SAFE_INTEGER, true), { device, event: event as LogEvent | undefined });
  const items = rows.slice(0, limit).map((r) => ({
    time: new Date(r.time).toISOString(), event: r.event, from: r.oldPath, to: r.newPath, device: r.device, caller: r.caller, rules: r.rules, trigger: r.trigger, message: r.message,
  }));
  const filter = [device === undefined ? "" : ` of device ${device}`, event === undefined ? "" : ` with event ${event}`].join("");
  return {
    summary: rows.length === 0 ? `No log entry${filter}.` : `Showing ${items.length} of ${count(rows.length, "log entry", "log entries")}${filter}, newest first.`,
    effect: "none",
    details: items.map((i) => `${i.time} ${i.event} ${i.from}${i.to === undefined ? "" : ` -> ${i.to}`} (${i.device}${i.caller === undefined ? "" : `, ${i.caller}`})`),
    data: { total: rows.length, truncated: rows.length > items.length, items },
  };
}

/** `name` und `check-name` rechnen ohne Datei über dieselbe Plugin-API wie fremde Plugins, nur mit einem Protokoll, das nichts schreibt: Eine Leseaktion
 *  meldet keinen Effekt. Wer den Aufruf im Protokoll haben will, ruft `sanitizeName` der API. Sie brauchen den laufenden Motor nicht, nur die Einstellungen. */
const calculator = (host: SanitizerController): ReturnType<typeof createApi> => createApi({ settings: () => host.settings, logChange: () => {} });

function nameOf(call: CliCall): { name: string; kind: (typeof KINDS)[number] } {
  return { name: call.values.name ?? "", kind: cliChoiceParam(call.values, "kind", KINDS, "file") };
}

function allowedName(host: SanitizerController, call: CliCall): CliOutcome {
  const { name, kind } = nameOf(call);
  const r = calculator(host).sanitizeName(name, { caller: "cli", kind });
  if ("error" in r) throw new CliActionError("usage", r.message);
  return { summary: r.name, effect: "none", data: { name: r.name, changed: r.changed, hits: r.hits } };
}

function checkName(host: SanitizerController, call: CliCall): CliOutcome {
  const { name, kind } = nameOf(call);
  const r = calculator(host).checkName(name, { kind });
  if ("error" in r) throw new CliActionError("usage", r.message);
  const rules = [...new Set(r.hits.map((h) => h.rule))].join(", ");
  return { summary: r.valid ? "valid" : `invalid: ${rules}`, effect: "none", data: { valid: r.valid, hits: r.hits } };
}

export function filenameSanitizerCliActions(host: SanitizerController): CliAction[] {
  return [
    {
      name: "check",
      description: "List the names in one file (path=), in a folder (folder=) or in the whole vault (all, the default) that break the file name rules, each with the new name and whether the plugin would rename it or leave it for a review. Only computes: writes nothing.",
      writes: false,
      scope: ["path", "folder", "all"],
      params: [LIMIT],
      run: (call) => check(host, call),
    },
    {
      name: "repair",
      description: "Rename, in one file (path=), inside a folder (folder=, not the folder itself) or in the whole vault (all), every name the app would rename without asking; the rest stays and is named in needs_review. A badly named folder above the scope is left as it is and named in data.outside_scope. Renaming goes through Obsidian, which also updates the links in other notes; each rename adds a line to the plugin's log.",
      writes: true,
      dryRun: true,
      scope: ["path", "folder", "all"],
      writesTo: { description: "one line per rename in the log of this device, a file in the log folder of the settings", state: "log_folder" },
      preview: (call) => previewRepair(host, call),
      run: (call) => runRepair(host, call),
    },
    {
      name: "review-list",
      description: "Read the review list of the plugin: path, proposed name and reason. Applying it stays in the app.",
      writes: false,
      params: [LIMIT],
      run: (call) => reviewList(host, call),
    },
    {
      name: "log",
      description: "Read the log of the plugin, newest first.",
      writes: false,
      params: [
        LIMIT,
        { name: "device", value: "<name>", description: "Only entries of this device." },
        { name: "event", value: "<event>", description: `Only entries with this event, as the log stores it: ${LOG_EVENTS.join(", ")}.` },
      ],
      run: (call) => readLog(host, call),
    },
    {
      name: "name",
      description: "Turn a title (name=) into an allowed file name by the file name rules of the settings, without a file: the text answer is the name alone, format=json adds changed and hits. Only computes: writes nothing, not even a log line.",
      writes: false,
      params: [NAME, KIND],
      run: (call) => allowedName(host, call),
    },
    {
      name: "check-name",
      description: "Say whether a name (name=) is allowed by the file name rules of the settings, without a file: the text answer is valid or invalid with the rules it breaks. Only computes: writes nothing.",
      writes: false,
      params: [NAME, KIND],
      run: (call) => checkName(host, call),
    },
  ];
}

/** Was der Statusbefehl zeigt: nur Schalter und kurze Werte, weder Ausnahmen noch Ersetzungen. `pending` erst, wenn der Motor läuft (vorher wäre 0 gelogen). */
export function filenameSanitizerCliState(host: SanitizerController): Record<string, unknown> {
  const s = host.settings;
  return {
    mode: s.mode === "auto" ? "automatic" : "confirm",
    device_repairs: host.device.repairs,
    ...(host.engine.ready() ? { pending: host.engine.pending().length } : {}),
    link_updates: host.engine.linkAuto(),
    quiet_ms: s.quietMs,
    log_folder: cliStateText(s.logFolder),
    log_keep_months: s.logKeepMonths,
  };
}

export function registerFilenameSanitizerCli(plugin: Plugin, host: SanitizerController): CliRegistration {
  return registerCliActions(plugin, filenameSanitizerCliActions(host), { state: () => filenameSanitizerCliState(host) });
}
