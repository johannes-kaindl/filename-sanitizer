// vendored from obsidian-kit@0.174.0, src/apps/filename-sanitizer/obsidian/settings-tab.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { PluginSettingTab, Setting, type App, type Plugin, type SettingDefinitionItem } from "obsidian";
import type { SanitizerController } from "./controller";
import { checkNumber, trySetPolicy, type NumberKey, type PolicyField } from "../core/settings";
import { DEFAULT_FILENAME_POLICY, checkFolderPath, type ReplaceableRule } from "../../../kit/filename-policy";
import { getLang, t } from "../../../kit/i18n";
import { matchIgnoreChain, parsePatterns } from "../../../kit/ignore";
import { splitList } from "../../../kit/split-list";
import { FolderSuggest } from "../../../kit-obsidian/folder-suggest";
import { lineListSettingDefinition } from "../../../kit-obsidian/line-list-setting";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { settingBodyHost } from "../../../kit-obsidian/setting-body-host";
import { descRow, rawSettingItem, type RawSettingItem } from "../../../kit-obsidian/setting-rows";
import { linksFollowMoves } from "../../../kit-obsidian/link-update-setting";

const RULES: readonly ReplaceableRule[] = ["colon-space", "colon", "question", "star", "quote", "lt", "gt", "backslash", "slash", "pipe", "hash", "caret", "bracket-open", "bracket-close"];
const LOG_GROUPS = ["origin", "effect", "environment", "frontmatter", "content"] as const;

export class FilenameSanitizerSettingTab extends PluginSettingTab {
  constructor(app: App, plugin: Plugin, readonly host: SanitizerController) {
    super(app, plugin);
    // Kurzwert und Warnzeichen der Bereiche nach jedem Speichern nachziehen, wenn sich etwas Sichtbares geändert hat (Kit `settings-overview`).
    installSettingsOverviewRefresh(this, () => this.areas(), plugin);
  }

  /** Deklarativ: Obsidian rendert die Definitionen selbst. Hilfe-Zeile (UI-STANDARD §8) zuerst, dann die Bereiche der Kit-Übersicht (Unterseiten ab 20 Zeilen). */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const lang = getLang() === "de" ? "de" : "en";
    return settingsOverviewDefinitions({
      help: { repo: "filename-sanitizer", lang }, areas: this.areas(), lang,
      layout: {
        tab: this,
        value: () => this.host.settings.settingsLayout,
        onChange: async (value) => {
          const before = this.host.settings.settingsLayout;
          this.host.settings.settingsLayout = value;
          // Scheitert das Speichern, gilt weiter der gespeicherte Stand (der Baustein meldet den Fehler).
          try { await this.host.saveSettings(); } catch (e) { this.host.settings.settingsLayout = before; throw e; }
        },
      },
    });
  }

  /** Fachbereiche Reparatur, Ausnahmen, Ersetzungen, Protokoll; fest Ablage (Protokollordner, Gerätename, Aufbewahrung) und Erweitert. */
  private areas(): SettingsArea[] {
    const s = this.host.settings;
    return [
      {
        kind: "fach", name: t("group.repair"), desc: t("area.repairDesc"),
        displayValue: () => t(`set.mode.${s.mode}`),
        status: () => (this.linkAuto() ? null : "warning"),
        items: [
          // Weglassen statt verstecken: Obsidian zieht auch nach einer versteckten Zeile die Trennlinie über der nächsten.
          ...(this.linkAuto() ? [] : [{ name: t("set.linkWarning"), render: (st: Setting) => { settingBodyHost(st).createDiv({ cls: "fsan-warning", text: t("set.linkWarning") }); } }]),
          { name: t("set.mode"), desc: t("set.modeDesc"), render: (st: Setting) => { this.renderMode(st); } },
          { name: t("set.device"), desc: t("set.deviceDesc"), render: (st: Setting) => { this.renderDevice(st); } },
          { name: t("set.notice"), desc: t("set.noticeDesc"), control: { type: "toggle", key: "showNotice" } },
          { name: t("set.alias"), desc: t("set.aliasDesc"), control: { type: "toggle", key: "aliasOldName" } },
        ].map(rawSettingItem),
      },
      { kind: "fach", name: t("group.exceptions"), desc: t("area.exceptionsDesc"), items: [this.exceptionsRow()] },
      { kind: "fach", name: t("group.replacements"), desc: t("area.replacementsDesc"), items: this.replacementRows() },
      { kind: "fach", name: t("group.log"), desc: t("area.logDesc"), items: this.logRows() },
      { kind: "storage", items: this.storageRows() },
      { kind: "advanced", items: this.advancedRows() },
    ];
  }

  /** K1: Ausnahmen als Zeilenliste (Kit `line-list-setting`): ein Muster je Zeile, ein Hinweis je ungültigem Muster, die Zahl der Pfade, die sie treffen. Gespeichert wird beim Verlassen; danach läuft ein Scan. */
  private exceptionsRow(): SettingDefinitionItem {
    return lineListSettingDefinition({
      name: t("set.exceptions"),
      desc: t("set.exceptionsDesc"),
      value: () => this.host.settings.exceptions,
      onChange: async (text) => { await this.setExceptions(text); },
      validate: (entry) => (parsePatterns(entry).invalid.length > 0 ? t("set.patternInvalid") : null),
      countMatches: (entries) => this.countException(entries.join("\n")),
      rows: 5,
      lang: getLang() === "de" ? "de" : "en",
    });
  }

  /** Wie viele Dateien und Ordner im Tresor die Muster treffen (ohne Rücksicht darauf, ob ihr Name gültig ist; eine Ausnahme wirkt nur bei einem ungültigen Namen). */
  private countException(patterns: string): number {
    const rules = parsePatterns(patterns).rules;
    if (rules.length === 0) return 0;
    const files = (this.app.vault as unknown as { getAllLoadedFiles?: () => { path: string }[] }).getAllLoadedFiles?.() ?? [];
    return files.filter((f) => f.path !== "" && f.path !== "/" && matchIgnoreChain(rules, f.path) !== null).length;
  }

  /** Host-Vertrag der deklarativen Controls (nativ ab 1.13 und im Kit-Walker). */
  getControlValue(key: string): unknown {
    return (this.host.settings as unknown as Record<string, unknown>)[key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const s = this.host.settings;
    switch (key) {
      case "showNotice": s.showNotice = Boolean(value); break;
      case "aliasOldName": s.aliasOldName = Boolean(value); break;
      case "mode": s.mode = value === "review" ? "review" : "auto"; break;
      case "exceptions": s.exceptions = typeof value === "string" ? value : ""; break;
      case "logFolder": {
        const r = checkFolderPath(typeof value === "string" ? value : "", s.policy);
        if (!r.ok) return;
        s.logFolder = r.folder; break;
      }
      case "logFrontmatterKeys": s.logFrontmatterKeys = splitList(String(value)); break;
      default: return;
    }
    await this.host.saveSettings();
    if (key === "exceptions") await this.host.engine.scanNow();
    // Kein update() hier: ein Neuaufbau nähme dem nächsten Feld den Fokus. Was sich sichtbar ändert (Kurzwert „Betriebsart“), zieht die Hülle der Kit-Übersicht nach.
  }

  /** Die Ausnahmen speichern und neu prüfen. */
  async setExceptions(text: string): Promise<void> { await this.setControlValue("exceptions", text); }

  /** Eine Zahl aus einem Textfeld; `false`, wenn sie nicht gespeichert wurde. */
  async setNumber(key: NumberKey, raw: string): Promise<boolean> {
    const r = checkNumber(key, raw);
    if (!r.ok) return false;
    this.host.settings[key] = r.value;
    await this.host.saveSettings();
    return true;
  }

  /** Setzt den Protokollordner nur, wenn jedes Segment nach der Richtlinie ein gültiger Ordnername ist. */
  async setLogFolder(raw: string): Promise<{ ok: true } | { ok: false; bad: string }> {
    const r = checkFolderPath(raw, this.host.settings.policy);
    if (!r.ok) return r;
    await this.setControlValue("logFolder", r.folder);
    return { ok: true };
  }

  /** Ändert ein Richtlinien-Feld nur, wenn die Richtlinie danach gültig bleibt. */
  async setPolicyField(field: PolicyField, value: string | number): Promise<{ ok: true } | { ok: false; badChars: string }> {
    const r = trySetPolicy(this.host.settings.policy, field, value);
    if (!r.ok) return r;
    this.host.settings.policy = r.policy;
    await this.host.saveSettings();
    return { ok: true };
  }

  setDeviceRepairs(on: boolean): void { this.host.device.setRepairs(on); this.host.engine.deviceChanged(); }
  setDeviceName(name: string): void { this.host.device.setName(name); }

  /** Baut die Definitionen neu auf (Obsidian ≥ 1.13, `minAppVersion` 1.15.0: es gibt keinen Rückfall mehr). */
  private refreshUi(): void {
    this.update();
  }

  private linkAuto(): boolean {
    return linksFollowMoves(this.app);
  }

  private renderMode(setting: Setting): void {
    setting.setName(t("set.mode")).setDesc(t("set.modeDesc"));
    setting.addDropdown((d) => {
      d.addOption("auto", t("set.mode.auto")).addOption("review", t("set.mode.review")).setValue(this.host.settings.mode);
      d.selectEl.setAttribute("aria-label", t("set.mode"));
      d.onChange((v) => { void this.setControlValue("mode", v); });
    });
  }

  private renderDevice(setting: Setting): void {
    setting.setName(t("set.device")).setDesc(t("set.deviceDesc"));
    setting.addToggle((tg) => {
      tg.setValue(this.host.device.repairs);
      tg.toggleEl.setAttribute("aria-label", t("set.device"));
      tg.onChange((v) => { this.setDeviceRepairs(v); });
    });
  }

  private note(parent: HTMLElement): HTMLElement {
    return parent.createDiv({ cls: "fsan-note" });
  }

  /** Ersetzungen: eine Erklärzeile und eine Zeile je Regel (Text und Zurücksetzen), flach in der Unterseite. */
  private replacementRows(): SettingDefinitionItem[] {
    const rules: RawSettingItem[] = RULES.map((rule) => ({ name: t(`rule.${rule}`), render: (row: Setting) => { this.renderRule(row, rule); } }));
    return [descRow("", t("set.replacementsDesc")), ...rules.map(rawSettingItem)];
  }

  private renderRule(row: Setting, rule: ReplaceableRule): void {
    row.setName(t(`rule.${rule}`));
    const msg = this.note(row.descEl);
    const commit = async (value: string, input: HTMLInputElement): Promise<void> => {
      const r = await this.setPolicyField(rule, value);
      msg.setText(r.ok ? "" : t("set.invalidReplacement", r.badChars));
      msg.toggleClass("fsan-warning", !r.ok);
      if (!r.ok) input.value = this.host.settings.policy.replacements[rule];
    };
    row.addText((tx) => {
      tx.setValue(this.host.settings.policy.replacements[rule]);
      tx.inputEl.setAttribute("aria-label", t(`rule.${rule}`));
      tx.inputEl.addEventListener("blur", () => { if (tx.getValue() !== this.host.settings.policy.replacements[rule]) void commit(tx.getValue(), tx.inputEl); });
    });
    row.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip(t("set.reset")).onClick(() => {
      void this.setPolicyField(rule, DEFAULT_FILENAME_POLICY.replacements[rule]).then(() => { this.refreshUi(); });
    }));
  }

  /** Protokoll: was ein Eintrag festhält. */
  private logRows(): SettingDefinitionItem[] {
    const s = this.host.settings;
    const rows: RawSettingItem[] = LOG_GROUPS.map((g) => ({
      name: t(`set.log.${g}`), desc: t(`set.log.${g}Desc`),
      render: (st: Setting) => {
        st.setName(t(`set.log.${g}`)).setDesc(t(`set.log.${g}Desc`)).addToggle((tg) => {
          tg.setValue(s.logFields[g]);
          tg.toggleEl.setAttribute("aria-label", t(`set.log.${g}`));
          tg.onChange((v) => { s.logFields[g] = v; void this.host.saveSettings(); });
        });
      },
    }));
    rows.push({
      name: t("set.logFrontmatterKeys"), desc: t("set.logFrontmatterKeysDesc"),
      render: (st) => {
        st.setName(t("set.logFrontmatterKeys")).setDesc(t("set.logFrontmatterKeysDesc")).addText((tx) => {
          tx.setValue(s.logFrontmatterKeys.join(", "));
          tx.inputEl.setAttribute("aria-label", t("set.logFrontmatterKeys"));
          tx.inputEl.addEventListener("blur", () => { if (splitList(tx.getValue()).join(",") !== s.logFrontmatterKeys.join(",")) void this.setControlValue("logFrontmatterKeys", tx.getValue()); });
        });
      },
    });
    rows.push({ name: t("set.logContentChars"), desc: t("set.logContentCharsDesc"), render: (st) => { this.numberRow(st, "logContentChars", t("set.logContentChars"), t("set.logContentCharsDesc")); } });
    return rows.map(rawSettingItem);
  }

  /** Ablage: wohin das Protokoll geht, unter welchem Gerätenamen und wie lange es bleibt. */
  private storageRows(): SettingDefinitionItem[] {
    const s = this.host.settings;
    const rows: RawSettingItem[] = [
      {
        name: t("set.logFolder"), desc: t("set.logFolderDesc"),
        render: (folderRow) => {
          folderRow.setName(t("set.logFolder")).setDesc(t("set.logFolderDesc"));
          const folderMsg = this.note(folderRow.descEl);
          folderRow.addText((tx) => {
            tx.setValue(s.logFolder);
            tx.inputEl.setAttribute("aria-label", t("set.logFolder"));
            new FolderSuggest(this.app, tx.inputEl);
            tx.inputEl.addEventListener("blur", () => {
              if (tx.getValue().trim() === s.logFolder) return;
              void this.setLogFolder(tx.getValue()).then((r) => {
                folderMsg.setText(r.ok ? "" : t("set.invalidFolder", r.bad));
                folderMsg.toggleClass("fsan-warning", !r.ok);
                if (!r.ok) tx.setValue(this.host.settings.logFolder);
              });
            });
          });
        },
      },
      {
        name: t("set.deviceName"), desc: t("set.deviceNameDesc"),
        render: (st) => {
          st.setName(t("set.deviceName")).setDesc(t("set.deviceNameDesc")).addText((tx) => {
            tx.setValue(this.host.device.name);
            tx.inputEl.setAttribute("aria-label", t("set.deviceName"));
            tx.inputEl.addEventListener("blur", () => { this.setDeviceName(tx.getValue()); });
          });
        },
      },
      { name: t("set.logKeep"), desc: t("set.logKeepDesc"), render: (st) => { this.numberRow(st, "logKeepMonths", t("set.logKeep"), t("set.logKeepDesc")); } },
    ];
    return rows.map(rawSettingItem);
  }

  /** Erweitert: Ruhezeit und die Grenzen der Richtlinie. */
  private advancedRows(): SettingDefinitionItem[] {
    const rows: RawSettingItem[] = [
      { name: t("set.quiet"), desc: t("set.quietDesc"), render: (st) => { this.numberRow(st, "quietMs", t("set.quiet"), t("set.quietDesc")); } },
      { name: t("set.maxBytes"), desc: t("set.maxBytesDesc"), render: (st) => { this.policyRow(st, "maxBytes", t("set.maxBytes"), t("set.maxBytesDesc")); } },
      { name: t("set.extraChars"), desc: t("set.extraCharsDesc"), render: (st) => { this.policyRow(st, "extraChars", t("set.extraChars"), t("set.extraCharsDesc")); } },
      { name: t("set.extraReplacement"), render: (st) => { this.policyRow(st, "extraReplacement", t("set.extraReplacement"), ""); } },
    ];
    return rows.map(rawSettingItem);
  }

  private numberRow(row: Setting, key: NumberKey, name: string, desc: string): void {
    row.setName(name).setDesc(desc);
    const msg = this.note(row.descEl);
    row.addText((tx) => {
      tx.setValue(String(this.host.settings[key]));
      tx.inputEl.setAttribute("aria-label", name);
      tx.inputEl.inputMode = "numeric";
      tx.inputEl.addEventListener("blur", () => {
        void this.setNumber(key, tx.getValue()).then((ok) => {
          msg.setText(ok ? "" : t("set.invalidValue", tx.getValue()));
          msg.toggleClass("fsan-warning", !ok);
          if (!ok) tx.setValue(String(this.host.settings[key]));
        });
      });
    });
  }

  private policyRow(row: Setting, field: "maxBytes" | "extraChars" | "extraReplacement", name: string, desc: string): void {
    row.setName(name);
    if (desc !== "") row.setDesc(desc);
    const msg = this.note(row.descEl);
    const current = (): string => String(this.host.settings.policy[field]);
    row.addText((tx) => {
      tx.setValue(current());
      tx.inputEl.setAttribute("aria-label", name);
      tx.inputEl.addEventListener("blur", () => {
        const raw = tx.getValue();
        if (field === "maxBytes" && !/^\d+$/.test(raw.trim())) { msg.setText(t("set.invalidValue", raw)); msg.toggleClass("fsan-warning", true); tx.setValue(current()); return; }
        void this.setPolicyField(field, field === "maxBytes" ? Number(raw.trim()) : raw).then((r) => {
          msg.setText(r.ok ? "" : field === "maxBytes" ? t("set.invalidValue", raw) : t("set.invalidReplacement", r.badChars));
          msg.toggleClass("fsan-warning", !r.ok);
          if (!r.ok) tx.setValue(current());
        });
      });
    });
  }
}
