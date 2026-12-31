// vendored from obsidian-kit@0.174.0, src/apps/filename-sanitizer/obsidian/controller.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Ablauf von Filename Sanitizer: lädt die Einstellungen, verdrahtet Gerätewerte, Protokoll, Plugin-API v1, Motor, Ansicht, Befehle und Einstellungs-Tab. `plugin` trägt nur Speicher und Registrierung. */
import { Notice, Platform, type App, type Plugin } from "obsidian";
import { t } from "../../../kit/i18n";
import type { CliRegistration } from "../../../kit-obsidian/cli-actions";
import type { FilenameSanitizerApi } from "../../../kit/filename-sanitizer-source";
import { createApi } from "../core/api";
import { toLogEntry } from "../core/log-entry";
import { loadSettings, type SanitizerSettings } from "../core/settings";
import { tn } from "../strings";
import { registerFilenameSanitizerCli } from "./cli";
import { createDeviceState } from "./device";
import { RepairEngine } from "./engine";
import { createLogStore } from "./log-store";
import { FilenameSanitizerSettingTab } from "./settings-tab";
import { SanitizerView, VIEW_TYPE_SANITIZER, type SanitizerTab } from "./view";
import { openMainView } from "../../../kit-obsidian/sidebar-view";
import { startedOver } from "../../../kit-obsidian/external-settings";

function platformName(): string {
  if (Platform.isIosApp) return "iOS";
  if (Platform.isAndroidApp) return "Android";
  if (Platform.isMobile) return "mobile";
  if (Platform.isMacOS) return "macOS";
  if (Platform.isWin) return "Windows";
  return Platform.isLinux ? "Linux" : "desktop";
}

export class SanitizerController {
  readonly app: App;
  settings: SanitizerSettings = loadSettings(null);
  /** Öffentliche Plugin-API v1; `main.ts` stellt sie als `app.plugins.plugins["filename-sanitizer"].api` bereit. */
  api!: FilenameSanitizerApi;
  engine!: RepairEngine;
  device!: ReturnType<typeof createDeviceState>;
  /** Klick auf das Popup nach Reparaturen; `null` tut nichts. */
  openLog: (() => void) | null = null;
  logStore!: ReturnType<typeof createLogStore>;
  /** Was am Obsidian-CLI angemeldet wurde (auf Apps ohne die API: nichts). */
  cli!: CliRegistration;
  private settingTab: FilenameSanitizerSettingTab | null = null;

  constructor(private readonly plugin: Plugin) {
    this.app = plugin.app;
  }

  async load(): Promise<void> {
    this.settings = loadSettings(await this.plugin.loadData());
    // Betriebsart, Ausnahmen und Aufbewahrung sind verloren. Mit den Vorgaben benennte die Automatik um, was die Person ausgenommen hatte, und ältere Protokolle gingen weg: beides wartet, bis sie es wieder einstellt.
    if (startedOver(this.plugin)) {
      this.settings = { ...this.settings, mode: "review", logKeepMonths: 0 };
      await this.plugin.saveData(this.settings);
    }
    this.device = createDeviceState(this.app);
    // Der Gerätename wird beim ersten Lesen erzeugt und gespeichert. Hier, damit später nichts mehr schreibt, das nur liest (Probelauf am CLI: Name der Protokolldatei).
    this.device.ensureName();
    this.logStore = createLogStore(this.app, { settings: () => this.settings, deviceName: () => this.device.name });
    this.api = createApi({
      settings: () => this.settings,
      logChange: (caller, before, result) => {
        void this.logStore.write(toLogEntry({
          time: Date.now(), event: "repariert", oldPath: before, newPath: result.name, rules: result.hits.map((h) => h.rule),
          trigger: "api", caller, device: this.device.name, mode: this.settings.mode,
        }, this.settings.logFields), Date.now());
      },
    });
    this.engine = new RepairEngine(this.app, {
      settings: () => this.settings, device: this.device, log: this.logStore,
      timers: { setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (h) => { window.clearTimeout(h); } },
      now: () => Date.now(),
      environment: () => ({ pluginVersion: this.plugin.manifest.version, obsidianVersion: (this.app as unknown as { appVersion?: string }).appVersion ?? "", platform: platformName() }),
      notify: (b) => {
        const text = b.single ? t("notice.repaired.one", b.single.oldName, b.single.newName) : t("notice.repaired.many", b.count);
        this.notice(text, true);
      },
      notifyRepeat: (path) => { this.notice(t("notice.repeat", path), false); },
      notifyStalled: (path) => { this.notice(t("notice.stalled", path), false); },
      notifyLinkSetting: () => { this.notice(t("notice.linkSetting"), false); },
    });
    this.openLog = () => { void this.activateView("log"); };
    this.plugin.registerView(VIEW_TYPE_SANITIZER, (leaf) => new SanitizerView(leaf, this));
    this.plugin.addCommand({ id: "open-review-and-log", name: t("cmd.open"), icon: "list-checks", callback: () => { void this.activateView("review"); } });
    this.plugin.addCommand({
      id: "check-file-names", name: t("cmd.check"), icon: "scan-search",
      callback: async () => {
        await this.engine.scanNow();
        const n = this.engine.pending().length;
        this.notice(n === 0 ? t("cmd.checkDone.none") : tn("cmd.checkDone.some", n), false);
      },
    });
    this.settingTab = new FilenameSanitizerSettingTab(this.app, this.plugin, this);
    this.plugin.addSettingTab(this.settingTab);
    this.cli = registerFilenameSanitizerCli(this.plugin, this);
    this.engine.start();
    void this.logStore.rotate(Date.now());
  }

  unload(): void {
    this.engine.stop();
  }

  /** data.json kam von außen (Sync): derselbe Prüfweg wie beim Start, ohne zu speichern. */
  reloadSettings(data: Record<string, unknown>): void {
    this.settings = loadSettings(data);
    this.engine.policyChanged();
    this.settingTab?.update();
  }

  async saveSettings(): Promise<void> {
    await this.plugin.saveData(this.settings);
    this.engine.policyChanged();
  }

  async activateView(tab: SanitizerTab): Promise<void> {
    const leaf = await openMainView(this.app.workspace, VIEW_TYPE_SANITIZER);
    if (leaf?.view instanceof SanitizerView) leaf.view.showTab(tab);
  }

  /** Ein Popup; mit `openOnClick` öffnet ein Klick das Protokoll. */
  notice(text: string, openOnClick: boolean): void {
    const n = new Notice(text, openOnClick ? 8000 : 15000);
    if (openOnClick) n.messageEl.addEventListener("click", () => { this.openLog?.(); });
  }
}
