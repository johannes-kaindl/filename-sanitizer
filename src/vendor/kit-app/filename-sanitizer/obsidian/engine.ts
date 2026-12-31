// vendored from obsidian-kit@0.174.0, src/apps/filename-sanitizer/obsidian/engine.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { createSignal } from "../../../kit/typed-emitter";
import { TFile, TFolder } from "obsidian";
import type { App, EventRef, TAbstractFile } from "obsidian";
import { OWN_TARGET_TTL_MS, RENAME_DEADLINE_MS, REPEAT_LIMIT, REPEAT_WINDOW_MS } from "../core/constants";
import { decide, initialSnapshot, orderForRepair, targetFor, type Decision, type TargetState, type Trigger } from "../core/decide";
import { toLogEntry, summarizeBurst, type LogEvent, type LogInput } from "../core/log-entry";
import type { PlanCase, RepairPlan, RepairReport } from "../core/plan";
import { ancestorsOf, movedPath } from "../../../kit/rel-path";
import { errorMessage } from "../../../kit/error-message";
import { debounced, debouncedByKey, type Debounced, type DebouncedByKey } from "../../../kit/debounce";
import { createRepeatGuard } from "../../../kit/repeat-guard";
import { bytesEqual } from "../../../kit/bytes-equal";
import { baseName, splitFileName } from "../../../kit/rel-path";
import { withTimeout, type TimeoutTimers as Timers } from "../../../kit/timeout";
import { vaultDirname } from "../../../kit/vault-path";
import type { ReviewEntry } from "../core/review-entry";
import { scanDecisions } from "../core/scan";
import type { SanitizerSettings } from "../core/settings";
import { applyPolicy, checkSegment, type FilenameHit } from "../../../kit/filename-policy";
import { linkSourcesTo } from "../../../kit/link-sources";
import { linksFollowMoves } from "../../../kit-obsidian/link-update-setting";
import { editFrontmatter } from "../../../kit-obsidian/edit-frontmatter";
import { quietValue, unquietValue } from "../../../kit/quiet-marks";

export type { ReviewEntry };

export interface DeviceState {
  repairs: boolean;
  name: string;
  snapshot: () => Set<string>;
  hasSnapshot: () => boolean;
  saveSnapshot: (paths: string[]) => void;
  /** Stand der Richtlinie, gegen den der Altbestand zuletzt abgeglichen wurde; `null` vor dem ersten Abgleich. */
  policyKey: () => string | null;
  savePolicyKey: (key: string) => void;
}

export interface LogStore {
  /** Hängt die Zeile im Hintergrund an; das Versprechen sagt, ob sie in der Datei steht (es wirft nie). */
  write: (entry: Record<string, unknown>, time: number) => Promise<boolean>;
  /** Die Datei, in die eine Zeile mit dieser Zeit gehört. */
  pathFor: (time: number) => string;
  /** Die neuesten Zeilen. Ein Lesefehler ergibt eine leere Liste; mit `strict` wirft er (wer „nichts da“ behauptet, muss gelesen haben). */
  read: (limit: number, strict?: boolean) => Promise<LogInput[]>;
  rotate: (now: number) => Promise<void>;
}

export interface EngineDeps {
  settings: () => SanitizerSettings;
  device: DeviceState;
  log: LogStore;
  notify: (burst: ReturnType<typeof summarizeBurst>) => void;
  notifyRepeat: (path: string) => void;
  notifyStalled?: (path: string) => void;
  /** Einmal je Sitzung, wenn die Automatik wegen `alwaysUpdateLinks` aus ruht. */
  notifyLinkSetting?: () => void;
  environment?: () => { pluginVersion: string; obsidianVersion: string; platform: string };
  timers: Timers;
  now: () => number;
}

/** Zeit ohne weitere Reparatur, nach der das gebündelte Popup erscheint. */
const BURST_MS = 2000;
/** Größere Dateien werden für den Dublettenvergleich nicht gelesen (Speicher, Mobilgeräte); sie gelten als verschieden und bekommen eine Nummer. */
const MAX_COMPARE_BYTES = 50_000_000;
const fold = (s: string): string => s.normalize("NFC").toLowerCase();
const unique = <T,>(xs: T[]): T[] => [...new Set(xs)];

/** Was vor der Umbenennung gelesen wurde und danach ins Protokoll gehört. */
interface RenameContext {
  oldPath: string;
  rules: string[];
  stat: { ctime: number; mtime: number; size: number } | null;
  frontmatter: Record<string, unknown> | undefined;
  content: string | undefined;
  /** Links auf den alten Pfad, vor der Umbenennung gezählt; `undefined`, wenn Obsidian keine Zahl liefert. */
  linksChanged: number | undefined;
}

/** Wie eine Umbenennung ausging. `gone`: die Datei ist inzwischen woanders. `taken`: das Ziel ist inzwischen belegt. */
type RenameOutcome = { kind: "renamed" | "gone" | "taken" | "timeout" } | { kind: "failed"; message: string };

/** Repariert Namen, die fremde Schreiber anlegen: Ruhezeit, Neuprüfung, eine Umbenennung zur Zeit, nie ein Überschreiben. */
export class RepairEngine {
  private readonly review = new Map<string, ReviewEntry>();
  private readonly changed = createSignal({ onListenerError: (e) => { console.warn("filename-sanitizer: listener failed", e); } });
  private readonly guard;
  private readonly triggers = new Map<string, Trigger>();
  private readonly logged = new Set<string>();
  private readonly repeatNoted = new Set<string>();
  private readonly ownTargets = new Set<string>();
  private readonly ownPrefixes = new Set<string>();
  /** Ruhezeit je Pfad (code-kit `debouncedByKey`): fällig erst, wenn `quietMs` lang kein neuer Anstoß für den Pfad kam. */
  private queue: DebouncedByKey<string, []> | null = null;
  private refs: EventRef[] = [];
  private chain: Promise<void> = Promise.resolve();
  /** Alle Reparaturen eines Schubs ergeben ein Popup: es geht raus, wenn `BURST_MS` lang keine dazukam (code-kit `debounced`). */
  private readonly burstFlush: Debounced<[], void>;
  private halted = false;
  private readonly lateTimers = new Set<number>();
  private quiet = false;
  /** Während einer Reparatur eines Bereichs: je Protokollzeile die Datei, in der sie steht (`null`: nicht geschrieben). */
  private runLines: Promise<string | null>[] | null = null;
  private linkNoted = false;
  private stopped = true;
  private burst: { oldName: string; newName: string }[] = [];

  constructor(private readonly app: App, private readonly deps: EngineDeps) {
    this.guard = createRepeatGuard({ limit: REPEAT_LIMIT, windowMs: REPEAT_WINDOW_MS, now: () => deps.now() });
    this.burstFlush = debounced(() => { this.flushBurst(); }, BURST_MS, deps.timers);
  }

  start(): void {
    this.stopped = false;
    this.halted = false;
    this.ownTargets.clear();
    this.ownPrefixes.clear();
    this.app.workspace.onLayoutReady(() => { if (!this.stopped) this.begin(); });
  }

  stop(): void {
    this.stopped = true;
    this.queue?.dispose();
    this.queue = null;
    this.burstFlush.cancel();
    this.flushBurst();
    for (const h of this.lateTimers) this.deps.timers.clearTimeout(h);
    this.lateTimers.clear();
    for (const r of this.refs) this.app.vault.offref(r);
    this.refs = [];
  }

  pending(): ReviewEntry[] {
    return [...this.review.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  onChange(cb: () => void): () => void {
    return this.changed.on(cb);
  }

  /** Eine Einstellung dieses Geräts wurde umgestellt: Die Prüfliste zeichnet neu, geprüft wird nichts. */
  deviceChanged(): void { this.changed.emit(); }

  /**
   * Eine Regeländerung (auch von einem anderen Gerät mitsynchronisiert) macht Bestandsnamen ungültig, die vorher gültig waren:
   * sie gelten als Altbestand und gehen in die Prüfliste, die Automatik fasst sie nicht an (Entscheidung 2026-11-08).
   * Ohne gespeicherten Stand (ältere Installation) gibt es nichts zu vergleichen; er wird nur festgehalten.
   */
  private absorbPolicyChange(entries: { path: string; isFolder: boolean }[]): boolean {
    const device = this.deps.device;
    const key = this.policyKey();
    const stored = device.policyKey();
    if (stored === key) return false;
    if (stored !== null) device.saveSnapshot([...new Set([...device.snapshot(), ...initialSnapshot(entries, this.deps.settings().policy)])]);
    device.savePolicyKey(key);
    return true;
  }

  private policyKey(): string { return JSON.stringify(this.deps.settings().policy); }

  /** Nach dem Speichern der Einstellungen: neu betroffener Bestand wird Altbestand und erscheint in der Prüfliste, bevor ein Ereignis ihn umbenennt. */
  policyChanged(): void {
    if (!this.deps.device.hasSnapshot()) return;
    if (this.absorbPolicyChange(this.entries())) void this.scanNow();
  }

  /** Alle Dateien und Ordner des Vaults, ohne die Wurzel. */
  private entries(): { path: string; isFolder: boolean }[] {
    return this.app.vault.getAllLoadedFiles()
      .filter((f) => f.path !== "" && f.path !== "/")
      .map((f) => ({ path: f.path, isFolder: f instanceof TFolder }));
  }

  /** Prüft den ganzen Vault; der Start ruft es einmal. */
  async scanNow(): Promise<void> {
    const settings = this.deps.settings();
    const device = this.deps.device;
    const entries = this.entries();
    if (!device.hasSnapshot()) { device.saveSnapshot(initialSnapshot(entries, settings.policy)); device.savePolicyKey(this.policyKey()); }
    else this.absorbPolicyChange(entries);
    this.quiet = true;
    this.review.clear();
    const found = scanDecisions(entries, {
      settings, linkAuto: this.linkAuto(), snapshot: device.snapshot(), trigger: "start",
      targetState: () => "free", isBlocked: (p) => this.guard.isBlocked(p),
    });
    for (const { entry, decision } of found) {
      if (decision.kind === "review") this.setReview(entry.path, entry.isFolder, decision.reason, decision.hits);
      else if (decision.kind === "rename" || decision.kind === "identical") {
        if (device.repairs) void this.run(() => this.process(entry.path, "start"));
        else this.setReview(entry.path, entry.isFolder, "mode", decision.kind === "rename" ? decision.hits : []);
      }
    }
    this.quiet = false;
    this.emit();
    await this.chain;
  }

  /** Benennt die angehakten Einträge der Prüfliste um; nicht genannte bleiben in der Liste. */
  async applyReview(paths: string[], skipped: readonly string[] = []): Promise<void> {
    if (!this.deps.device.repairs) return;
    const chosen = orderForRepair(paths.map((p) => this.review.get(p)).filter((e): e is ReviewEntry => e !== undefined));
    for (const e of chosen) this.write({ event: "bestätigt", oldPath: e.path, newPath: e.target, rules: unique(e.hits.map((h) => h.rule)), trigger: "list" });
    // „Übersprungen“ heißt: bei dieser Anwendung abgewählt und in der Liste geblieben; je Pfad einmal, auch wenn der Haken mehrmals wechselt.
    for (const p of skipped) {
      const e = this.review.get(p);
      const key = `übersprungen:${p}`;
      if (!e || paths.includes(p) || this.logged.has(key)) continue;
      this.logged.add(key);
      this.write({ event: "übersprungen", oldPath: e.path, newPath: e.target || undefined, rules: unique(e.hits.map((h) => h.rule)), trigger: "list" });
    }
    for (const e of chosen) void this.run(() => this.process(e.path, "list"));
    await this.chain;
  }

  // ---- Plan und Reparatur eines Bereichs ---------------------------------

  /** Läuft der Motor (Layout bereit, Altbestand aufgenommen, nicht entladen)? Vorher ist kein Plan zu verlassen: der Altbestand wäre unbekannt. */
  ready(): boolean { return !this.stopped && this.queue !== null; }

  /** Was eine Reparatur der Pfade in `inScope` täte. Rechnet nur: keine Prüfliste, kein Schnappschuss, keine Protokollzeile. */
  plan(inScope: (path: string) => boolean): Promise<RepairPlan> {
    return this.enqueue(() => this.computePlan(inScope));
  }

  /**
   * Führt den Plan für `inScope` aus: benennt um, was die Oberfläche ohne Rückfrage umbenennt, auf demselben Weg wie die Automatik. Außerhalb
   * des Bereichs wird nichts umbenannt (auch kein Ordner darüber), nichts kommt später noch einmal dran, und zurückgehaltene Fälle bleiben, wie sie sind.
   */
  repair(inScope: (path: string) => boolean): Promise<RepairReport> {
    return this.enqueue(async () => {
      const plan = await this.computePlan(inScope);
      const report: RepairReport = { renamed: [], held: [], failed: [], excepted: plan.excepted, outside: plan.outside, timedOut: false, uncertain: [], logFiles: [], logFailed: false, linkedFrom: [] };
      const linked = new Set<string>();
      this.runLines = [];
      try {
        await this.repairCases(plan.cases, report, linked);
      } finally {
        const lines = await Promise.all(this.runLines);
        this.runLines = null;
        report.logFiles = unique(lines.filter((p): p is string => p !== null));
        report.logFailed = lines.includes(null);
        report.linkedFrom = [...linked];
      }
      return report;
    });
  }

  private async repairCases(cases: readonly PlanCase[], report: RepairReport, linked: Set<string>): Promise<void> {
    const moves = new Map<string, string>();
    /** Ordner, die dieser Lauf umbenennt: ihre Inhalte verlieren dabei die laufende Ruhezeit. */
    const folders = cases.filter((c) => c.isFolder && c.action === "rename").map((c) => `${c.path}/`);
    for (const c of cases) {
      const path = movedPath(c.path, moves);
      const hold = (reason: ReviewEntry["reason"], to: string): void => {
        report.held.push({ ...c, path, to, action: "review", reason });
        // Was darunter zurückbleibt, kommt nicht von selbst wieder dran: es steht sofort in der Prüfliste, wo die Antwort hinweist.
        if (folders.some((f) => c.path.startsWith(f))) this.setReview(path, c.isFolder, reason, checkSegment(baseName(path), this.deps.settings().policy, c.isFolder ? "folder" : "file"), to);
      };
      // Eine Dublette kann an einem Ziel hängen, das erst dieser Lauf belegt: sie wird neu entschieden, alles andere Zurückgehaltene bleibt.
      if (c.action === "review" && c.reason !== "identical") { hold(c.reason ?? "mode", movedPath(c.to, moves)); continue; }
      // `getAbstractFileByPath`: Datei ODER Ordner, der Sanitizer repariert beide Arten.
      const file = this.app.vault.getAbstractFileByPath(path);
      if (this.stopped || !(file instanceof TFile || file instanceof TFolder)) {
        report.failed.push({ path, to: c.to, message: this.stopped ? "the plugin was unloaded during the run" : "the file moved or disappeared before the rename" });
        continue;
      }
      // Neuprüfung gegen den Stand nach den vorigen Umbenennungen: dieselbe Entscheidung wie beim Planen.
      const decision = await this.resolve(file, "cli");
      if (decision.kind === "exception") { report.excepted++; continue; }
      if (decision.kind === "none") continue;
      if (decision.kind === "identical") { hold("identical", decision.target); continue; }
      if (decision.kind === "review") { hold(decision.reason, this.proposedTarget(path, c.isFolder)); continue; }
      if (c.action === "review") { report.failed.push({ path, to: decision.target, message: "planned as a duplicate of a file that was not renamed; nothing done, run again" }); continue; }
      const held = this.holdReason("cli");
      if (held) { hold(held, decision.target); continue; }
      const outcome = await this.doRename(file, decision, "cli");
      if (outcome.kind === "renamed") {
        for (const note of c.linkedFrom) linked.add(note);
        report.renamed.push({ from: c.path, to: file.path });
        if (c.isFolder) moves.set(c.path, file.path);
        continue;
      }
      if (outcome.kind === "timeout") report.timedOut = true;
      // Gescheitert und trotzdem verschoben: was sonst noch geschah, ist offen.
      else if (file.path !== path) { report.uncertain.push(file.path); if (c.isFolder) moves.set(c.path, file.path); }
      const message = outcome.kind === "failed" ? outcome.message
        : outcome.kind === "timeout" ? `the rename did not finish within ${RENAME_DEADLINE_MS} ms; automatic repair is paused until restart`
          : outcome.kind === "taken" ? "the target name was taken meanwhile" : "the file moved or disappeared before the rename";
      report.failed.push({ path, to: decision.target, message });
    }
  }

  private async computePlan(inScope: (path: string) => boolean): Promise<RepairPlan> {
    const ctx = {
      settings: this.deps.settings(), linkAuto: this.linkAuto(), snapshot: this.deps.device.snapshot(), trigger: "cli" as const,
      targetState: (): TargetState => "free", isBlocked: (p: string) => this.guard.isBlocked(p),
    };
    const cases: PlanCase[] = [];
    const outside = new Set<string>();
    /** Ordner, die der Plan umbenennt, und Ziele, die er schon vergeben hat. */
    const moves = new Map<string, string>();
    const claimed = new Map<string, TAbstractFile>();
    let excepted = 0;
    for (const { entry, decision: first } of scanDecisions(this.entries().filter((e) => inScope(e.path)), ctx)) {
      // Eine Ausnahme kann auch erst auf den Pfad unter einem umbenannten Ordner passen; der Lauf sieht dann diesen.
      const later = movedPath(entry.path, moves);
      if (first.kind === "exception" || scanDecisions([{ path: later, isFolder: entry.isFolder }], ctx)[0]?.decision.kind === "exception") { excepted++; continue; }
      // `getAbstractFileByPath`: Datei ODER Ordner, der Sanitizer repariert beide Arten.
      const file = this.app.vault.getAbstractFileByPath(entry.path);
      if (!(file instanceof TFile) && !(file instanceof TFolder)) continue;
      // Eine Rückfrage hängt nicht am Zielnamen (`decide` fragt davor): nur eine Umbenennung braucht den Blick auf belegte Namen, wie in `scanNow`.
      const decision = first.kind === "review" ? first : await this.resolve(file, "cli", claimed);
      if (decision.kind === "none" || decision.kind === "exception") continue;
      const above = ancestorsOf(entry.path).filter((p) => !inScope(p) && this.app.vault.getFolderByPath(p) !== null).map((p) => ({ path: p, isFolder: true }));
      for (const found of scanDecisions(above, ctx)) if (found.decision.kind !== "exception") outside.add(found.entry.path);
      const base = { path: entry.path, isFolder: entry.isFolder, rules: decision.kind === "identical" ? [] : unique(decision.hits.map((h) => h.rule)), linkedFrom: [] as string[] };
      if (decision.kind === "identical") { cases.push({ ...base, to: decision.target, action: "review", reason: "identical" }); continue; }
      if (decision.kind === "review") { cases.push({ ...base, to: this.proposedTarget(entry.path, entry.isFolder), action: "review", reason: decision.reason }); continue; }
      const held = this.holdReason("cli");
      if (held) { cases.push({ ...base, to: decision.target, action: "review", reason: held }); continue; }
      claimed.set(fold(decision.target), file);
      const to = movedPath(decision.target, moves);
      if (entry.isFolder) moves.set(entry.path, to);
      cases.push({ ...base, to, action: "rename", linkedFrom: [...(this.linkSources(entry.path, entry.isFolder)?.keys() ?? [])] });
    }
    return { cases, excepted, outside: [...outside], logFile: this.deps.log.pathFor(this.deps.now()) };
  }

  // ---- Ereignisse -------------------------------------------------------

  private begin(): void {
    const settings = this.deps.settings();
    this.queue = debouncedByKey<string, [], void, number>((p) => { const trigger = this.triggers.get(p) ?? "modify"; this.triggers.delete(p); void this.run(() => this.process(p, trigger)); }, settings.quietMs, this.deps.timers);
    this.refs.push(
      this.app.vault.on("create", (f) => { this.onEvent(f, "create"); }),
      this.app.vault.on("modify", (f) => { this.onEvent(f, "modify"); }),
      this.app.vault.on("rename", (f, old) => { this.onRename(f, old); }),
      this.app.vault.on("delete", (f) => { this.onDelete(f); }),
    );
    void this.scanNow();
  }

  private isOwn(path: string): boolean {
    if (this.ownTargets.has(path)) return true;
    for (const p of this.ownPrefixes) if (path.startsWith(p)) return true;
    return false;
  }

  private hasFinding(path: string, isFolder: boolean): boolean {
    return checkSegment(baseName(path), this.deps.settings().policy, isFolder ? "folder" : "file").length > 0;
  }

  private onEvent(file: TAbstractFile, trigger: Trigger): void {
    if (!this.queue) return;
    const isFolder = file instanceof TFolder;
    if (!isFolder && !(file instanceof TFile)) return;
    if (this.isOwn(file.path)) return;
    if (!this.hasFinding(file.path, isFolder)) { this.queue.cancel(file.path); this.dropReview(file.path); return; }
    this.triggers.set(file.path, trigger);
    this.queue.schedule(file.path);
  }

  private onRename(file: TAbstractFile, oldPath: string): void {
    this.queue?.cancel(oldPath);
    this.triggers.delete(oldPath);
    const isFolder = file instanceof TFolder;
    const kept = this.review.get(oldPath);
    this.dropReview(oldPath);
    this.moveInSnapshot(oldPath, file.path, isFolder);
    // Ein Eintrag der Prüfliste (auch der Kinder eines umbenannten Ordners) zieht mit; ohne Fund am neuen Pfad ist er erledigt.
    if (kept && this.hasFinding(file.path, isFolder)) this.setReview(file.path, isFolder, kept.reason, kept.hits);
    this.onEvent(file, "rename");
  }

  /** Der Schnappschuss des Altbestands ist nach Pfad geschlüsselt: eine Umbenennung (auch von außen, durch Sync) nimmt den Eintrag mit. */
  private moveInSnapshot(oldPath: string, newPath: string, isFolder: boolean): void {
    const device = this.deps.device;
    if (!device.hasSnapshot()) return;
    const snap = device.snapshot();
    if (!snap.has(oldPath)) return;
    snap.delete(oldPath);
    if (this.hasFinding(newPath, isFolder)) snap.add(newPath);
    device.saveSnapshot([...snap]);
  }

  private onDelete(file: TAbstractFile): void {
    this.queue?.cancel(file.path);
    this.triggers.delete(file.path);
    this.dropReview(file.path);
  }

  // ---- Ablauf -----------------------------------------------------------

  /** Eine Aufgabe nach der anderen. */
  private run(task: () => Promise<void>): Promise<void> {
    return this.enqueue(task).catch(() => undefined);
  }

  /** Wie `run`, gibt aber Ergebnis und Fehler an den Aufrufer; die Kette läuft nach einem Fehler weiter. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const p = this.chain.then(task);
    this.chain = p.then(() => undefined, () => undefined);
    return p;
  }

  private scheduleFlush(): void {
    this.burstFlush.schedule();
  }

  private flushBurst(): void {
    if (this.burst.length === 0) return;
    const items = this.burst; this.burst = [];
    if (this.deps.settings().showNotice) this.deps.notify(summarizeBurst(items));
  }

  /** Obsidians „Automatically update internal links“; ohne sie benennt das Plugin nichts selbst um. */
  linkAuto(): boolean {
    return linksFollowMoves(this.app);
  }

  private async process(path: string, trigger: Trigger): Promise<void> {
    if (this.stopped) return;
    // `getAbstractFileByPath`: Datei ODER Ordner, der Sanitizer repariert beide Arten.
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file) { this.dropReview(path); return; }
    if (!(file instanceof TFile) && !(file instanceof TFolder)) return;
    // Aus der Prüfliste kommen die Ordner selbst in `paths` (Ordner zuerst); ein nicht angehakter Elternordner bleibt, wie er ist.
    if (trigger !== "list") await this.repairAncestors(file, trigger);
    // Der Ordner kann den Pfad verändert haben; ab hier zählt `file.path`.
    const decision = await this.resolve(file, trigger);
    const current = file.path;
    const isFolder = file instanceof TFolder;
    switch (decision.kind) {
      case "none":
      case "exception":
        this.dropReview(path); this.dropReview(current); return;
      case "review":
        this.setReview(current, isFolder, decision.reason, decision.hits);
        if (decision.reason === "link-setting" && !this.linkNoted) { this.linkNoted = true; this.deps.notifyLinkSetting?.(); }
        if (decision.reason === "repeat") this.noteRepeat(file, trigger);
        else if (decision.reason !== "legacy") this.logOnce(file, "vorgemerkt", trigger, decision.hits, decision.reason);
        return;
      case "identical":
        this.setReview(current, isFolder, "identical", [], decision.target);
        this.logOnce(file, "identisch", trigger, [], undefined, decision.target);
        return;
      case "rename": {
        const held = this.holdReason(trigger);
        if (held) { this.setReview(current, isFolder, held, decision.hits, decision.target); return; }
        await this.doRename(file, decision, trigger);
      }
    }
  }

  /** Warum eine fällige Umbenennung trotzdem nicht läuft; Automatik, Plan und Reparatur eines Bereichs fragen dieselbe Stelle. */
  private holdReason(trigger: Trigger): "mode" | "stalled" | null {
    if (!this.deps.device.repairs && trigger !== "list") return "mode";
    return this.halted ? "stalled" : null;
  }

  /** Ein Ordner mit falschem Namen kommt vor seinem Inhalt dran. */
  private async repairAncestors(file: TFile | TFolder, trigger: Trigger): Promise<void> {
    for (let depth = 1; ; depth++) {
      const parts = file.path.split("/");
      if (depth >= parts.length) return;
      const prefix = parts.slice(0, depth).join("/");
      const folder = this.app.vault.getFolderByPath(prefix);
      if (folder && this.hasFinding(prefix, true)) await this.process(prefix, trigger);
    }
  }

  /** `decide` ist synchron; Inhaltsvergleiche für belegte Ziele werden vorab gelesen und wiederholt eingespielt. `claimed`: Ziele, die ein Plan schon vergeben hat. */
  private async resolve(file: TFile | TFolder, trigger: Trigger, claimed?: ReadonlyMap<string, TAbstractFile>): Promise<Decision> {
    const cache = new Map<string, TargetState>();
    for (let round = 0; round < 50; round++) {
      const missing: { target: string; other: TFile }[] = [];
      const decision = decide({
        path: file.path, isFolder: file instanceof TFolder, settings: this.deps.settings(), linkAuto: this.linkAuto(),
        inSnapshot: this.deps.device.snapshot().has(file.path), repeatBlocked: this.guard.isBlocked(file.path), trigger,
        targetState: (target) => {
          const other = this.lookup(target) ?? claimed?.get(fold(target));
          if (!other) return "free";
          if (other instanceof TFolder) return file instanceof TFolder ? "folder-exists" : "different";
          if (file instanceof TFolder || !(other instanceof TFile)) return "different";
          const hit = cache.get(target);
          if (hit) return hit;
          missing.push({ target, other });
          return "different";
        },
      });
      if (missing.length === 0 || !(file instanceof TFile)) return decision;
      for (const m of missing) cache.set(m.target, await this.sameBytes(file, m.other) ? "same-content" : "different");
    }
    return { kind: "review", reason: "repeat", hits: [] };
  }

  private async sameBytes(a: TFile, b: TFile): Promise<boolean> {
    if (a.stat.size !== b.stat.size || a.stat.size > MAX_COMPARE_BYTES) return false;
    try {
      const [x, y] = await Promise.all([this.app.vault.readBinary(a), this.app.vault.readBinary(b)]);
      return bytesEqual(new Uint8Array(x), new Uint8Array(y));
    } catch { return false; }
  }

  /** Ziel suchen, wie Dateisysteme es sehen: auch bei anderer Groß-/Kleinschreibung und Unicode-Form im selben Ordner (macOS). */
  private lookup(path: string): TAbstractFile | null {
    // `getAbstractFileByPath`: Datei ODER Ordner, der Sanitizer repariert beide Arten.
    const exact = this.app.vault.getAbstractFileByPath(path);
    if (exact) return exact;
    const dir = vaultDirname(path);
    const root = (this.app.vault as unknown as { getRoot?: () => TAbstractFile }).getRoot?.();
    const parent = dir === "" ? root : this.app.vault.getFolderByPath(dir);
    if (!(parent instanceof TFolder)) return null;
    const key = fold(baseName(path));
    return parent.children.find((c) => fold(c.name) === key) ?? null;
  }

  /** Welche Notizen auf den Pfad (bei einem Ordner: auf alles darunter) zeigen, je mit der Zahl ihrer Links; Obsidian schreibt sie bei der Umbenennung um. */
  private linkSources(path: string, isFolder: boolean): Map<string, number> | undefined {
    const resolved = this.app.metadataCache?.resolvedLinks as Record<string, Record<string, number>> | undefined;
    if (!resolved) return undefined;
    const prefix = `${path}/`;
    return linkSourcesTo(resolved, (to) => to === path || (isFolder && to.startsWith(prefix)));
  }

  /** Wie viele Links im Vault auf den Pfad zeigen; `undefined`, wenn Obsidian keine Zahl liefert. */
  private countLinksTo(path: string, isFolder: boolean): number | undefined {
    const sources = this.linkSources(path, isFolder);
    return sources && [...sources.values()].reduce((sum, n) => sum + n, 0);
  }

  private retry(path: string, trigger: Trigger): void {
    this.triggers.set(path, trigger);
    this.queue?.schedule(path);
  }

  private async renameWithDeadline(file: TFile | TFolder, target: string): Promise<{ outcome: "ok" | "timeout"; done: Promise<void> }> {
    const done = Promise.resolve(this.app.fileManager.renameFile(file, target)).then(() => undefined);
    done.catch(() => undefined);
    const result = await withTimeout(done, RENAME_DEADLINE_MS, this.deps.timers);
    return { outcome: result.timedOut ? "timeout" : "ok", done };
  }

  /** Eine Umbenennung mit Neuprüfung, Frist und Protokoll. Beim Auslöser `cli` kommt nichts später noch einmal dran: der Aufrufer bekommt den Ausgang. */
  private async doRename(file: TFile | TFolder, d: Extract<Decision, { kind: "rename" }>, trigger: Trigger): Promise<RenameOutcome> {
    const settings = this.deps.settings();
    const oldPath = file.path;
    const isFolder = file instanceof TFolder;
    const stat = file instanceof TFile ? { ...file.stat } : null;
    const frontmatter = !isFolder && settings.logFields.frontmatter ? this.pickFrontmatter(file, settings.logFrontmatterKeys) : undefined;
    const content = file instanceof TFile && file.extension === "md" && settings.logFields.content ? await this.readHead(file, settings.logContentChars) : undefined;
    const rules = unique(d.hits.map((h) => h.rule));
    const linksChanged = this.countLinksTo(oldPath, isFolder);

    // Neuprüfung direkt vor dem Umbenennen (Spec § 6, Schritt 3): während der Lesezugriffe oben kann die Datei weggezogen sein oder das Ziel entstanden.
    // `getAbstractFileByPath` (hier und unten): Identitätsvergleich, `file` ist Datei ODER Ordner.
    if (this.app.vault.getAbstractFileByPath(oldPath) !== file) return { kind: "gone" };
    const again = (): void => { if (trigger !== "cli") this.retry(oldPath, trigger); };
    if (this.lookup(d.target)) { again(); return { kind: "taken" }; }

    this.ownTargets.add(d.target);
    if (isFolder) this.ownPrefixes.add(`${d.target}/`);
    let outcome: "ok" | "timeout"; let done: Promise<void>;
    try {
      ({ outcome, done } = await this.renameWithDeadline(file, d.target));
    } catch (e) {
      this.ownTargets.delete(d.target); this.ownPrefixes.delete(`${d.target}/`);
      const collision = /already exists/i.test(errorMessage(e));
      this.write({ event: collision ? "kollision" : "fehlgeschlagen", oldPath, newPath: d.target, rules, trigger, message: errorMessage(e) });
      // Ein Fehlschlag zählt für den Wiederholungsschutz und kommt, solange er nicht gesperrt ist, mit neuer Entscheidung wieder.
      this.guard.record(oldPath);
      if (this.app.vault.getAbstractFileByPath(oldPath) === file) {
        if (this.guard.isBlocked(oldPath)) { this.setReview(oldPath, isFolder, "repeat", d.hits, d.target); this.noteRepeat(file, trigger); }
        else again();
      }
      return { kind: "failed", message: errorMessage(e) };
    }
    if (outcome === "timeout") {
      this.halted = true;
      this.write({ event: "fehlgeschlagen", oldPath, newPath: d.target, rules, trigger, message: `rename exceeded ${RENAME_DEADLINE_MS} ms; automatic repair paused until restart` });
      this.deps.notifyStalled?.(oldPath);
      this.watchLateRename(done, file, d, trigger, { oldPath, rules, stat, frontmatter, content, linksChanged });
      return { kind: "timeout" };
    }
    this.ownTargets.delete(d.target); this.ownPrefixes.delete(`${d.target}/`);
    await this.finishRename(file, d, trigger, { oldPath, rules, stat, frontmatter, content, linksChanged });
    return { kind: "renamed" };
  }

  /**
   * Nach dem Fristablauf wartet der Dialog „Update links“ womöglich noch. Wird er später bestätigt, ist die Datei umbenannt:
   * das gehört ins Protokoll, und der eigene Zielpfad ist danach nichts Besonderes mehr. Bleibt der Dialog stehen,
   * räumt die Zeitgrenze den Zielpfad.
   */
  private watchLateRename(done: Promise<void>, file: TFile | TFolder, d: Extract<Decision, { kind: "rename" }>, trigger: Trigger, ctx: RenameContext): void {
    const release = (): void => { this.ownTargets.delete(d.target); this.ownPrefixes.delete(`${d.target}/`); };
    const handle = this.deps.timers.setTimeout(() => { this.lateTimers.delete(handle); release(); }, OWN_TARGET_TTL_MS);
    this.lateTimers.add(handle);
    const settle = (): void => { this.deps.timers.clearTimeout(handle); this.lateTimers.delete(handle); release(); };
    done.then(
      () => { settle(); return this.run(() => this.finishRename(file, d, trigger, ctx, true)); },
      (e: unknown) => { settle(); return this.run(() => { this.rejectedLate(file, d, trigger, ctx, e); return Promise.resolve(); }); },
    ).catch(() => undefined);
  }

  /**
   * Die hängende Umbenennung wurde nach dem Fristablauf abgelehnt (Ziel inzwischen von außen belegt, Abbruch): die Ablehnung gehört ins Protokoll,
   * und die Datei, die noch unter ihrem falschen Namen liegt, steht in der Prüfliste (Grund `stalled`), statt unsichtbar zu bleiben.
   * Ist sie inzwischen weggezogen, bleibt es beim Protokoll.
   */
  private rejectedLate(file: TFile | TFolder, d: Extract<Decision, { kind: "rename" }>, trigger: Trigger, ctx: RenameContext, error: unknown): void {
    const collision = /already exists/i.test(errorMessage(error));
    this.write({ event: collision ? "kollision" : "fehlgeschlagen", oldPath: ctx.oldPath, newPath: d.target, rules: ctx.rules, trigger, message: `rejected after the ${RENAME_DEADLINE_MS} ms deadline: ${errorMessage(error)}` });
    if (this.app.vault.getAbstractFileByPath(ctx.oldPath) === file) this.setReview(ctx.oldPath, file instanceof TFolder, "stalled", d.hits, d.target);
  }

  /** Alles, was nach einer gelungenen Umbenennung folgt: Alias, Sammelmeldung, Protokollzeile. */
  private async finishRename(file: TFile | TFolder, d: Extract<Decision, { kind: "rename" }>, trigger: Trigger, ctx: RenameContext, late = false): Promise<void> {
    const settings = this.deps.settings();
    const { oldPath, rules, stat, frontmatter, content, linksChanged } = ctx;
    this.guard.record(oldPath);
    this.dropReview(oldPath);

    let aliasSet = false; let aliasError: string | undefined;
    if (settings.aliasOldName && file instanceof TFile && file.extension === "md") {
      const old = splitFileName(oldPath).stem;
      try {
        // Die umbenannte Notiz ist oft offen: über den Editor, sonst legte Obsidians Sichern den Kopf ohne Alias darüber.
        await editFrontmatter(this.app, file, (fm) => {
          aliasSet = false; // darf mehrmals laufen, es zählt der letzte Durchgang
          const cur = fm.aliases;
          const list = Array.isArray(cur) ? cur.map(String) : typeof cur === "string" && cur !== "" ? [cur] : [];
          if (list.some((alias) => unquietValue(alias) === old)) return;
          // Der alte Name kann von überall kommen, in der Notiz ist er nur ein Name.
          fm.aliases = [...list, quietValue(old)]; aliasSet = true;
        });
      } catch (e) { aliasSet = false; aliasError = `alias not set: ${errorMessage(e)}`; }
    }
    // Ein vergebener Name hat die Nummer erzwungen: das gehört ins Protokoll, neben die Reparatur (Spec § 8).
    if (d.collisions) this.write({ event: "kollision", oldPath, newPath: d.target, rules, trigger, message: `${d.collisions} name(s) already taken, numbered` });
    this.burst.push({ oldName: baseName(oldPath), newName: baseName(d.target) });
    this.scheduleFlush();
    const now = this.deps.now();
    let environment: ReturnType<NonNullable<EngineDeps["environment"]>> | undefined;
    try { environment = this.deps.environment?.(); } catch { environment = undefined; }
    this.write({
      event: "repariert", oldPath, newPath: d.target, rules, trigger,
      origin: stat ? { ctime: stat.ctime, mtime: stat.mtime, size: stat.size, secondsToRepair: Math.max(0, Math.round((now - stat.ctime) / 1000)), burstCount: this.burst.length } : undefined,
      effect: linksChanged === undefined ? { aliasSet } : { aliasSet, linksChanged }, environment, frontmatter, content,
      message: [late ? `confirmed after the ${RENAME_DEADLINE_MS} ms deadline` : undefined, aliasError].filter(Boolean).join("; ") || undefined,
    });
    // Nach einer Umbenennung vom CLI zieht nichts nach: der Lauf hat alles in seinem Bereich selbst entschieden.
    if (file instanceof TFolder && trigger !== "cli") this.touchDescendants(file);
  }

  /** Der Ordner ist umbenannt; seine Kinder trugen den alten Pfad. Mit falschem Namen kommen sie neu in die Ruhezeit. */
  private touchDescendants(folder: TFolder, snapshot: ReadonlySet<string> = this.deps.device.snapshot()): void {
    for (const child of folder.children) {
      const isFolder = child instanceof TFolder;
      // Altbestand und Prüflisten-Einträge ziehen mit dem Ordner um (`onRename`) und bleiben, was sie waren.
      if (this.hasFinding(child.path, isFolder) && !this.review.has(child.path) && !snapshot.has(child.path)) this.retry(child.path, "rename");
      if (child instanceof TFolder) this.touchDescendants(child, snapshot);
    }
  }

  private pickFrontmatter(file: TFile, keys: string[]): Record<string, unknown> | undefined {
    const fm: Record<string, unknown> | undefined = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm) return undefined;
    const out: Record<string, unknown> = {};
    for (const k of keys) if (k in fm) out[k] = fm[k];
    return Object.keys(out).length > 0 ? out : undefined;
  }

  private async readHead(file: TFile, chars: number): Promise<string | undefined> {
    try { return (await this.app.vault.cachedRead(file)).slice(0, chars); } catch { return undefined; }
  }

  // ---- Prüfliste und Protokoll -----------------------------------------

  private setReview(path: string, isFolder: boolean, reason: ReviewEntry["reason"], hits: FilenameHit[], target?: string): void {
    const t = target ?? this.proposedTarget(path, isFolder);
    const old = this.review.get(path);
    if (old && old.reason === reason && old.target === t) return;
    this.review.set(path, { path, isFolder, target: t, reason, hits });
    this.emit();
  }

  /** Der Zielpfad, den die Richtlinie vorschlägt, ohne Blick auf belegte Namen. */
  private proposedTarget(path: string, isFolder: boolean): string {
    return targetFor(path, applyPolicy(baseName(path), this.deps.settings().policy, isFolder ? "folder" : "file").name);
  }

  private dropReview(path: string): void {
    this.repeatNoted.delete(path);
    if (this.review.delete(path)) this.emit();
  }

  private emit(): void {
    if (this.quiet) return;
    this.changed.emit();
  }

  private noteRepeat(file: TFile | TFolder, trigger: Trigger): void {
    if (this.repeatNoted.has(file.path)) return;
    this.repeatNoted.add(file.path);
    this.write({ event: "wiederholt", oldPath: file.path, rules: [], trigger });
    this.deps.notifyRepeat(file.path);
  }

  private logOnce(file: TFile | TFolder, event: LogEvent, trigger: Trigger, hits: FilenameHit[], reason?: string, newPath?: string): void {
    const key = `${event}:${file.path}`;
    if (this.logged.has(key)) return;
    this.logged.add(key);
    this.write({ event, oldPath: file.path, newPath, rules: unique(hits.map((h) => h.rule)), trigger, message: reason });
  }

  private write(p: Pick<LogInput, "event" | "oldPath" | "rules" | "trigger"> & Partial<LogInput>): void {
    const settings = this.deps.settings();
    const input: LogInput = { ...p, time: this.deps.now(), device: this.deps.device.name, mode: settings.mode };
    try {
      const written = this.deps.log.write(toLogEntry(input, settings.logFields), input.time);
      this.runLines?.push(written.then((ok) => (ok ? this.deps.log.pathFor(input.time) : null)));
    } catch { this.runLines?.push(Promise.resolve(null)); /* Ein Protokollfehler bricht nie eine Reparatur ab. */ }
  }
}
