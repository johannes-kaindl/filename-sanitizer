/**
 * Aufnahmen für die Store-Bilder und den README-Clip: dunkel, am Desktop mit Zoom, am Telefon in der Mobil-Emulation. Die README-Bilder bleiben bei
 * `shots.ts`. Vertrag: `docs/images/README.md` § Store listing. Gemeinsame Schritte (dunkel, Fenstermaß, Herkunft, Bild samt JSON):
 * `tools/obsidian-cdp/listing.ts` im Dach.
 *
 * Wie im GUI-Smoke ist der Treiber der „fremde Schreiber“: Notizen entstehen mit Node-`fs` im Staging-Vault. Die Beispielnamen stehen als Daten in
 * `docs/images/fixture/listing/notes.json`, nicht als Dateien: `:` und `?` im Dateinamen ließen sich unter Windows nicht auschecken.
 *
 * ```bash
 * npm run build && npm run shots -- --setup
 * # Zweitinstanz mit eigenem Profil und Port starten, Lock holen (Kopf von `shots.ts`), Arbeitsbaum committet
 * npm run listing -- --port <port> [--only reparatur,ergebnis]
 * ```
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv, cwd, env, exit } from "node:process";

import { type Cdp, attachTo, bereiteInstanzVor, clearNotices, oeffneBereich, oeffnePluginEinstellungen, requireUntil, requireVisible, schliesseEinstellungen } from "../../../tools/obsidian-cdp/cdp.js";
import { mobilAus, mobilEin } from "../../../tools/obsidian-cdp/chat-layout.js";
import { bereichSetzen, dunkelBereit, herkunftAus, nimmMotiv, sequenzSchrift, type Herkunft, type Motiv } from "../../../tools/obsidian-cdp/listing.js";
import type { Schritt } from "../../../tools/obsidian-cdp/sequenz.js";
import { aufnehmen, ergebnisSchreiben } from "../../../tools/obsidian-cdp/sequenz-aufnahme.js";
import { capture, type Rect } from "../../../tools/obsidian-cdp/shot.js";
import { requireEigenerBuild, stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";

const REPO_NAME = "filename-sanitizer";
const PLUGIN_ID = "filename-sanitizer";
const REPO_ROOT = cwd();
const OUT_DIR = join(REPO_ROOT, "out/listing");
const DIAGNOSE = env["LISTING_DIAGNOSE"] ?? OUT_DIR;
const SMOKE_NOTIZEN = join(REPO_ROOT, "fixtures/vault/notes");
const DATEN = JSON.parse(readFileSync(join(REPO_ROOT, "docs/images/fixture/listing/notes.json"), "utf-8")) as { gueltig: Record<string, string>; planMitEinbettung: string; fremd: Record<string, string> };

const ZOOM = 2;
/** iPhone Pro Max. */
const TELEFON: Rect = { x: 0, y: 0, width: 440, height: 956 };
/** Sequenz: 800 × 316 CSS-Pixel bei 150 %. Das Fenster ist höher als der Ausschnitt, damit die Vault-Zeile unten links nicht im Bild steht. */
const SEQUENZ = { name: "reparatur", zoom: 1.5, breite: 800, hoehe: 316, fensterHoehe: 370, dichte: 2 };
/** Kurze Ruhezeit nur für die Standbilder; die Sequenz läuft mit der Vorgabe (5 s), damit die genannte Wartezeit gemessen ist. */
const RUHE_STANDBILD = 1500;

const TACOS = "Tacos: Friday?.md";
const TACOS_NEU = "Tacos — Friday.md";
const PLAN = "Meal plan.md";

const q = (s: unknown): string => JSON.stringify(s);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const P = `app.plugins.plugins[${q(PLUGIN_ID)}]`;

let vaultDir = "";
/** Lage der Stellen je Aufnahme, in Bildpixeln: Grundlage für die Ausschnitte in `stueck.json` (`out/listing/stellen.json`). */
const stellen: Record<string, Record<string, number[][]>> = {};

const liesVault = (name: string): string => readFileSync(join(vaultDir, name), "utf-8");
const schreibVault = (name: string, text: string): void => writeFileSync(join(vaultDir, name), text);
const dateien = (namen: readonly string[]): Record<string, string> =>
  Object.fromEntries(namen.map((n) => {
    const text = DATEN.fremd[n] ?? DATEN.gueltig[n];
    if (text === undefined) throw new Error(`notes.json kennt ${n} nicht`);
    return [n, text];
  }));

/** Alle Notizen und Ordner des Staging-Vaults entfernen (nie `.obsidian`). `main` hat vorher geprüft, dass `vaultDir` der Staging-Vault ist. */
function leere(): void {
  for (const e of readdirSync(vaultDir)) if (e !== ".obsidian") rmSync(join(vaultDir, e), { recursive: true, force: true });
}

async function blaetterZu(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`
    app.workspace.leftSplit.collapse();
    const blaetter = [];
    app.workspace.iterateRootLeaves((l) => blaetter.push(l));
    for (const l of blaetter) l.detach();
    return true;
  `);
}

/** Erster Start des Plugins auf diesem Gerät: Plugin aus, Gerätewerte weg, Vault mit `vorhanden`, Einstellungen wie ausgeliefert plus `einstellungen`, Plugin an. */
async function neustart(cdp: Cdp, vorhanden: Record<string, string>, einstellungen: Record<string, unknown> = {}): Promise<void> {
  await schliesseEinstellungen(cdp);
  await blaetterZu(cdp);
  await cdp.evaluate(`try { await app.plugins.disablePlugin(${q(PLUGIN_ID)}); } catch {} for (const k of ["repairs", "name", "snapshot", "policy"]) app.saveLocalStorage("filename-sanitizer-" + k, null); return true;`);
  leere();
  const configDir = await cdp.evaluate<string>(`return app.vault.configDir;`);
  writeFileSync(join(vaultDir, configDir, "plugins", PLUGIN_ID, "data.json"), JSON.stringify(einstellungen));
  for (const [name, text] of Object.entries(vorhanden)) schreibVault(name, text);
  await sleep(1000);
  const soll = q(Object.keys(vorhanden).sort());
  await requireUntil(cdp, `JSON.stringify(app.vault.getFiles().map((f) => f.path).sort()) === ${q(soll)}`, "Obsidian zeigt nicht genau die Beispieldateien", 15_000, 250);
  await cdp.evaluate(`await app.plugins.enablePlugin(${q(PLUGIN_ID)}); app.vault.setConfig("alwaysUpdateLinks", true); return true;`);
  await requireUntil(cdp, `${P}?.controller?.engine?.ready()`, "Plugin nicht geladen oder Motor nicht bereit", 10_000, 200);
}

/** Der Protokollordner, wie in jedem Vault nach der ersten Reparatur: sonst erscheint er mitten im Ablauf oben im Explorer und alle Zeilen springen. */
async function protokollOrdner(cdp: Cdp): Promise<void> {
  mkdirSync(join(vaultDir, "Filename Sanitizer/Log"), { recursive: true });
  await requireUntil(cdp, `app.vault.getAbstractFileByPath("Filename Sanitizer/Log")`, "Der Protokollordner erscheint nicht", 8000, 200);
}

/** Fensterinhalt auf `breite` × `hoehe` CSS-Pixel ziehen (mit Zoom). */
async function fenster(cdp: Cdp, breite: number, hoehe: number): Promise<void> {
  const ist = await cdp.evaluate<{ w: number; h: number }>(`
    const { remote, webFrame } = window.require("electron");
    const win = remote.getCurrentWindow();
    win.setMinimumSize(200, 200);
    for (let i = 0; i < 4; i++) {
      const dx = ${breite} - window.innerWidth, dy = ${hoehe} - window.innerHeight;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break;
      const [w, h] = win.getSize(), z = webFrame.getZoomFactor();
      win.setSize(Math.round(w + dx * z), Math.round(h + dy * z));
      await new Promise((r) => setTimeout(r, 500));
    }
    return { w: window.innerWidth, h: window.innerHeight };
  `);
  if (Math.abs(ist.w - breite) > 2 || Math.abs(ist.h - hoehe) > 2) throw new Error(`Fenster ${ist.w} × ${ist.h} statt ${breite} × ${hoehe}`);
}

async function zoom(cdp: Cdp, faktor: number): Promise<void> {
  await cdp.evaluate(`window.require("electron").webFrame.setZoomFactor(${faktor}); await new Promise((r) => setTimeout(r, 500)); return true;`);
}

async function notizLesen(cdp: Cdp, name: string): Promise<void> {
  await cdp.evaluate(`
    const leaf = app.workspace.getLeaf(false);
    await leaf.openFile(app.vault.getAbstractFileByPath(${q(name)}), { state: { mode: "preview" } });
    app.workspace.setActiveLeaf(leaf, { focus: true });
    return true;
  `);
  await requireUntil(cdp, `[...document.querySelectorAll(".markdown-preview-view")].some((e) => e.getBoundingClientRect().width > 1)`, `${name} steht nicht im Lesemodus`, 8000, 200);
}

async function explorer(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`
    app.workspace.leftSplit.expand();
    app.workspace.leftSplit.setSize?.(200);
    const l = app.workspace.getLeavesOfType("file-explorer")[0];
    if (l) await app.workspace.revealLeaf(l);
    return true;
  `);
  await requireUntil(cdp, `[...document.querySelectorAll(".nav-file-title-content")].some((e) => e.getBoundingClientRect().width > 1)`, "Der Datei-Explorer zeigt keine Dateien", 8000, 200);
}

/** JS-Ausdruck: das sichtbare Element zu `selektor`, dessen Text genau `text` ist. */
const mitText = (selektor: string, text: string): string =>
  `[...document.querySelectorAll(${q(selektor)})].find((e) => e.textContent.trim() === ${q(text)} && e.getBoundingClientRect().width > 1)`;
const zeile = (name: string): string => mitText(".nav-file-title-content", name);
const linkIm = (text: string): string => mitText(".markdown-preview-view .internal-link", text);
/** Obsidian kennt den Link in der Notiz als Verweis auf genau diese Datei. */
const linkZeigtAuf = (ziel: string): string => `Boolean(app.metadataCache.resolvedLinks[${q(PLAN)}]?.[${q(ziel)}])`;

/** Lage aller sichtbaren Treffer relativ zu `box` in Bildpixeln festhalten. */
async function merke(cdp: Cdp, aufnahme: string, stelle: string, selektor: string, box: Rect, dichte: number): Promise<void> {
  const rs = await cdp.evaluate<number[][]>(`
    return [...document.querySelectorAll(${q(selektor)})].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1).map((r) => [r.x, r.y, r.width, r.height]);
  `);
  if (rs.length === 0) throw new Error(`${aufnahme}: nichts zu ${selektor}`);
  (stellen[aufnahme] ??= {})[stelle] = rs.map(([x = 0, y = 0, w = 0, h = 0]) => [x - box.x, y - box.y, w, h].map((v) => Math.round(v * dichte)));
}

const ganzesFenster = (cdp: Cdp): Promise<Rect> => cdp.evaluate<Rect>(`return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };`);

/** Echte Reparatur: erster Start ohne falsche Namen, dann legt der fremde Schreiber drei an. */
async function ergebnis(cdp: Cdp): Promise<Rect> {
  await zoom(cdp, ZOOM);
  await dunkelBereit(cdp, { zoom: ZOOM });
  await neustart(cdp, DATEN.gueltig, { quietMs: RUHE_STANDBILD });
  await protokollOrdner(cdp);
  await fenster(cdp, 560, 420);
  await notizLesen(cdp, PLAN);
  await explorer(cdp);
  for (const [name, text] of Object.entries(dateien([TACOS, "Invoice [paid].md", "Beach trip #2.md"]))) schreibVault(name, text);
  const neu = [TACOS_NEU, "Invoice (paid).md", "Beach trip 2.md"];
  await requireUntil(cdp, neu.map((n) => `app.vault.getAbstractFileByPath(${q(n)})`).join(" && "), "Die drei Dateien wurden nicht repariert", 20_000, 250);
  for (const n of neu) if (!existsSync(join(vaultDir, n))) throw new Error(`${n} fehlt auf der Platte`);
  await requireUntil(cdp, `${linkIm("Tacos — Friday")} && ${linkZeigtAuf(TACOS_NEU)}`, "Der Link im Meal plan ist nicht mitgewandert", 8000, 200);
  if (!liesVault(PLAN).includes("[[Tacos — Friday]]")) throw new Error(`Meal plan trägt nach der Reparatur nicht [[Tacos — Friday]]: ${liesVault(PLAN)}`);
  await sleep(2500);
  await clearNotices(cdp);
  const box = await ganzesFenster(cdp);
  await merke(cdp, "ergebnis", "explorer", ".nav-file-title-content, .nav-folder-title-content", box, 2 * ZOOM);
  await merke(cdp, "ergebnis", "notiz", ".markdown-preview-view h2, .markdown-preview-view p", box, 2 * ZOOM);
  return box;
}

/** Vorher und nachher aus demselben Aufbau: der Link in der Notiz, darunter die eingebettete Zielnotiz mit ihrem Dateinamen als Titel. */
async function paar(cdp: Cdp, nachher: boolean): Promise<Rect> {
  const name = nachher ? "nachher" : "vorher";
  await zoom(cdp, ZOOM);
  await dunkelBereit(cdp, { zoom: ZOOM });
  await cdp.evaluate(`app.vault.setConfig("showInlineTitle", false); return true;`);
  // „Review first“: die Datei wartet, bis bestätigt wird; so entsteht der Vorher-Zustand ohne Wettlauf mit der Ruhezeit.
  await neustart(cdp, { ...DATEN.gueltig, [PLAN]: DATEN.planMitEinbettung }, { mode: "review", quietMs: RUHE_STANDBILD });
  schreibVault(TACOS, DATEN.fremd[TACOS] as string);
  await requireUntil(cdp, `${P}.controller.engine.pending().some((e) => e.path === ${q(TACOS)})`, "Die neue Datei steht nicht in der Prüfliste", 12_000, 250);
  await requireUntil(cdp, linkZeigtAuf(TACOS), "Der Link zeigt vor der Reparatur nicht auf die Datei", 8000, 200);
  if (nachher) {
    await cdp.evaluate(`await ${P}.controller.engine.applyReview([${q(TACOS)}]); return true;`);
    await requireUntil(cdp, linkZeigtAuf(TACOS_NEU), "Der Link ist nicht mitgewandert (mit „?“ unbelegt: sonst Beispiel „Tacos: Friday“ nehmen)", 10_000, 200);
    if (!liesVault(PLAN).includes("[[Tacos — Friday]]")) throw new Error(`Meal plan ohne [[Tacos — Friday]]: ${liesVault(PLAN)}`);
  }
  const titel = (nachher ? TACOS_NEU : TACOS).replace(/\.md$/, "");
  await notizLesen(cdp, PLAN);
  const box = await bereichSetzen(cdp, 312, 204);
  await requireUntil(cdp, `${linkIm(titel)} && ${mitText(".markdown-embed-title", titel)}`, `Link und eingebettete Notiz zeigen nicht „${titel}“`, 8000, 200);
  await sleep(2500);
  await clearNotices(cdp);
  const unten = await cdp.evaluate<number>(`return Math.max(...[...document.querySelectorAll(".markdown-embed-content p")].map((e) => e.getBoundingClientRect().bottom), 0);`);
  if (unten === 0 || unten > box.y + box.height) throw new Error(`Die eingebettete Notiz passt nicht in den Ausschnitt (Unterkante ${unten}, Blatt bis ${box.y + box.height})`);
  await merke(cdp, name, "zeilen", ".markdown-preview-view p, .markdown-embed-title", box, 2 * ZOOM);
  return box;
}

/** Keine Karte und kein Knopf ragt über den rechten Rand des Blatts. */
async function nichtsAbgeschnitten(cdp: Cdp): Promise<void> {
  const raus = await cdp.evaluate<string[]>(`
    const rechts = app.workspace.activeLeaf.view.contentEl.getBoundingClientRect().right;
    return [...app.workspace.activeLeaf.view.contentEl.querySelectorAll("button, .okit-review-card, .okit-redline")]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > rechts + 1 || e.scrollWidth > e.clientWidth + 1); })
      .map((e) => e.textContent.trim().slice(0, 40));
  `);
  if (raus.length > 0) throw new Error(`abgeschnitten: ${raus.join(" | ")}`);
}

async function pruefansicht(cdp: Cdp, karten: number): Promise<void> {
  await cdp.evaluate(`await ${P}.controller.activateView("review"); return true;`);
  await requireUntil(cdp, `document.querySelectorAll(".okit-review-card").length === ${karten}`, `Die Prüfliste zeigt nicht ${karten} Karten`, 10_000, 200);
}

async function pruefliste(cdp: Cdp): Promise<Rect> {
  await zoom(cdp, ZOOM);
  await dunkelBereit(cdp, { zoom: ZOOM });
  const alt = ["Packing list?.md", "Beach trip #2.md", "Invoice [paid].md"];
  await neustart(cdp, { ...DATEN.gueltig, ...dateien(alt) });
  await pruefansicht(cdp, 3);
  const box = await bereichSetzen(cdp, 340, 430);
  await requireUntil(cdp, mitText(".fsan-apply button", "Rename 3 ticked"), "Der Knopf „Rename 3 ticked“ fehlt", 5000, 200);
  await nichtsAbgeschnitten(cdp);
  for (const n of alt) if (!existsSync(join(vaultDir, n))) throw new Error(`${n} wurde ohne Bestätigung umbenannt`);
  await merke(cdp, "pruefliste", "knopf", ".fsan-apply button", box, 2 * ZOOM);
  await merke(cdp, "pruefliste", "karten", ".okit-review-card", box, 2 * ZOOM);
  return box;
}

// --- Telefon: nur Anzeige. Das Gerät repariert dort ab Werk nicht; der Treiber stellt das nicht um. ---

const TELEFON_ALT = ["Beach trip #2.md", "Invoice [paid].md"];

async function telefonBestand(cdp: Cdp): Promise<void> {
  await neustart(cdp, { ...DATEN.gueltig, ...dateien(TELEFON_ALT) });
  if (await cdp.evaluate<boolean>(`return ${P}.controller.device.repairs;`)) throw new Error("am Telefon steht „This device repairs“ an, erwartet ist die Vorgabe aus");
}

function nichtsUmbenannt(): void {
  for (const n of TELEFON_ALT) if (!existsSync(join(vaultDir, n))) throw new Error(`${n} ist am Telefon umbenannt worden`);
}

async function prueflisteMobil(cdp: Cdp): Promise<Rect> {
  await telefonBestand(cdp);
  await pruefansicht(cdp, 2);
  await requireUntil(cdp, `document.querySelector(".fsan-warning")?.textContent.includes("This device does not repair")`, "Die Warnung „This device does not repair“ fehlt", 5000, 200);
  if (!(await cdp.evaluate<boolean>(`return document.querySelector(".fsan-apply button").disabled;`))) throw new Error("der Umbenennen-Knopf ist nicht gesperrt");
  await nichtsAbgeschnitten(cdp);
  nichtsUmbenannt();
  await clearNotices(cdp);
  await sleep(600);
  await merke(cdp, "pruefliste-mobil", "warnung", ".fsan-warning", TELEFON, 4);
  await merke(cdp, "pruefliste-mobil", "karten", ".okit-review-card", TELEFON, 4);
  return TELEFON;
}

async function listeVorherMobil(cdp: Cdp): Promise<Rect> {
  await telefonBestand(cdp);
  await explorer(cdp);
  await requireUntil(cdp, TELEFON_ALT.map((n) => zeile(n.replace(/\.md$/, ""))).join(" && "), "Die alten Namen stehen nicht in der Dateiliste", 8000, 200);
  nichtsUmbenannt();
  await sleep(800);
  await merke(cdp, "liste-vorher-mobil", "zeilen", ".nav-file-title-content", TELEFON, 4);
  return TELEFON;
}

async function repairMobil(cdp: Cdp): Promise<Rect> {
  await telefonBestand(cdp);
  const e = await oeffnePluginEinstellungen(cdp, PLUGIN_ID);
  await oeffneBereich(e.sicht, "Repair");
  const schalter = `[...document.querySelectorAll(".setting-item")].find((z) => z.getBoundingClientRect().width > 1 && z.querySelector(".setting-item-name")?.textContent.trim() === "This device repairs")`;
  await requireUntil(cdp, `${schalter} && !${schalter}.querySelector(".checkbox-container").classList.contains("is-enabled")`, "„This device repairs“ steht nicht sichtbar auf aus", 8000, 200);
  nichtsUmbenannt();
  await sleep(800);
  await merke(cdp, "repair-mobil", "zeilen", ".setting-item", TELEFON, 4);
  return TELEFON;
}

const still = (name: string, mobil: boolean, hauptstelle: string, run: (cdp: Cdp) => Promise<Rect>): Motiv<Cdp> => ({ name, mobil, hauptstelle, run });
const DESKTOP: Motiv<Cdp>[] = [
  still("ergebnis", false, ".nav-file-title-content", ergebnis),
  still("vorher", false, ".markdown-preview-view .internal-link", (c) => paar(c, false)),
  still("nachher", false, ".markdown-preview-view .internal-link", (c) => paar(c, true)),
  still("pruefliste", false, ".okit-redline", pruefliste),
];
const MOBIL: Motiv<Cdp>[] = [
  still("pruefliste-mobil", true, ".okit-redline", prueflisteMobil),
  still("liste-vorher-mobil", true, ".nav-file-title-content", listeVorherMobil),
  still("repair-mobil", true, ".setting-item-name", repairMobil),
];

/** Auf `bedingung` warten und die vergangene Zeit seit `ab` in Millisekunden liefern. */
async function gewartet(cdp: Cdp, bedingung: string, meldung: string, ab: number): Promise<number> {
  await requireUntil(cdp, bedingung, meldung, 20_000, 100);
  return Date.now() - ab;
}

/** Eine Meldung mit `text` steht ganz im Fenster und bewegt sich nicht mehr; halb hereingeglitten stünde sie im Clip sekundenlang still. */
async function meldungSteht(cdp: Cdp, text: string): Promise<void> {
  await requireUntil(cdp, `await (async () => {
    const alle = () => [...document.querySelectorAll(".notice")];
    if (!alle().some((e) => e.textContent.includes(${q(text)}))) return false;
    const lage = () => alle().map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top)]; });
    const eins = lage();
    await new Promise((r) => setTimeout(r, 150));
    return JSON.stringify(eins) === JSON.stringify(lage()) && eins.every(([, rechts]) => rechts <= window.innerWidth);
  })()`, `Die Meldung „${text}“ kommt nicht zur Ruhe`, 5_000, 100);
}

/** Die Sequenz für den Clip: Ruhe, neue Datei mit falschem Namen, umbenannt samt Link, Meldung. Wartezeit ist die Vorgabe des Plugins und wird gemessen. */
async function sequenz(cdp: Cdp, herkunft: Herkunft): Promise<string> {
  await zoom(cdp, SEQUENZ.zoom);
  await dunkelBereit(cdp, { zoom: SEQUENZ.zoom, hinweise: true });
  await neustart(cdp, DATEN.gueltig);
  await protokollOrdner(cdp);
  await fenster(cdp, SEQUENZ.breite, SEQUENZ.fensterHoehe);
  await notizLesen(cdp, PLAN);
  await explorer(cdp);
  await clearNotices(cdp);
  await sleep(800);
  const box: Rect = { x: 0, y: 0, width: SEQUENZ.breite, height: SEQUENZ.hoehe };
  const jeCss = SEQUENZ.dichte * SEQUENZ.zoom;
  const herk: Record<string, unknown> = { ...herkunft, license: "AGPL-3.0-or-later", theme: "Standard dunkel (Obsidian)", zoom: SEQUENZ.zoom, inhalt: "docs/images/fixture/listing/notes.json" };
  let start = 0;
  const schritte: Schritt[] = [
    {
      key: "Datei", kind: "key", target: "explorer", halt: 0.3,
      aktion: async () => {
        start = Date.now();
        schreibVault(TACOS, DATEN.fremd[TACOS] as string);
        await gewartet(cdp, `${zeile("Tacos: Friday?")} && ${linkIm("Tacos: Friday?")} && ${linkZeigtAuf(TACOS)}`, "Die neue Datei erscheint nicht mit aufgelöstem Link", start);
        await merke(cdp, SEQUENZ.name, "zeile-vorher", ".nav-file-title-content", box, jeCss);
        await merke(cdp, SEQUENZ.name, "notiz-vorher", ".markdown-preview-view p, .markdown-preview-view h2", box, jeCss);
      },
    },
    {
      key: "Umbenannt", kind: "key", target: "explorer und link", halt: 0.3,
      aktion: async () => {
        herk["wartezeit_ms"] = await gewartet(cdp, `${zeile("Tacos — Friday")} && ${linkIm("Tacos — Friday")} && ${linkZeigtAuf(TACOS_NEU)}`, "Datei oder Link wurden nicht umbenannt", start);
        await meldungSteht(cdp, "Updated 1 link");
        await merke(cdp, SEQUENZ.name, "zeile-nachher", ".nav-file-title-content", box, jeCss);
        await merke(cdp, SEQUENZ.name, "notiz-nachher", ".markdown-preview-view p, .markdown-preview-view h2", box, jeCss);
      },
    },
    {
      key: "Meldung", kind: "key", target: "meldung", halt: 0.5,
      aktion: async () => {
        herk["meldung_ms"] = await gewartet(cdp, `[...document.querySelectorAll(".notice")].some((e) => e.textContent.includes("Renamed"))`, "Die Meldung nach der Reparatur fehlt", start);
        await meldungSteht(cdp, "Renamed");
        await merke(cdp, SEQUENZ.name, "meldung", ".notice", box, jeCss);
      },
    },
  ];
  const faktor = SEQUENZ.zoom;
  const f = { x: 0, y: 0, width: box.width * faktor, height: box.height * faktor };
  const dpr = await cdp.evaluate<number>("return window.devicePixelRatio;");
  const ordner = join(OUT_DIR, SEQUENZ.name);
  const erg = await aufnehmen(cdp, SEQUENZ.name, schritte, { outDir: ordner, modus: "schritt", clip: f, scale: jeCss / dpr, anschlag: 0.1, vorhalt: 0.8, herkunft: herk });
  if (existsSync(join(vaultDir, TACOS)) || !existsSync(join(vaultDir, TACOS_NEU))) throw new Error("auf der Platte steht nicht der reparierte Name");
  if (!liesVault(PLAN).includes("[[Tacos — Friday]]")) throw new Error(`Meal plan ohne [[Tacos — Friday]]: ${liesVault(PLAN)}`);
  // Die kleinste Schrift im Bild ist die der Dateiliste.
  const schrift = await sequenzSchrift(cdp, ".nav-file-title-content", erg.pixel_je_css);
  console.log(`      · gemessen: umbenannt nach ${String(herk["wartezeit_ms"])} ms, Meldung nach ${String(herk["meldung_ms"])} ms`);
  return ergebnisSchreiben(ordner, { ...erg, ...schrift });
}

/** Der Staging-Vault wie nach `npm run shots -- --setup`: Notizen des Fixtures, keine Plugin-Einstellungen, keine Gerätewerte. */
async function wiederherstellen(cdp: Cdp): Promise<void> {
  await schliesseEinstellungen(cdp);
  await blaetterZu(cdp);
  await cdp.evaluate(`try { await app.plugins.disablePlugin(${q(PLUGIN_ID)}); } catch {} for (const k of ["repairs", "name", "snapshot", "policy"]) app.saveLocalStorage("filename-sanitizer-" + k, null); return true;`);
  leere();
  const configDir = await cdp.evaluate<string>(`return app.vault.configDir;`);
  rmSync(join(vaultDir, configDir, "plugins", PLUGIN_ID, "data.json"), { force: true });
  cpSync(SMOKE_NOTIZEN, vaultDir, { recursive: true });
  await cdp.evaluate(`await app.plugins.enablePlugin(${q(PLUGIN_ID)}); return true;`);
}

async function diagnose(cdp: Cdp, name: string): Promise<void> {
  try {
    mkdirSync(DIAGNOSE, { recursive: true });
    writeFileSync(join(DIAGNOSE, `diagnose-${name}.png`), await capture(cdp, undefined, 1));
  } catch { /* ohne Diagnosebild bleibt die Meldung */ }
}

async function main(): Promise<void> {
  const namen = [SEQUENZ.name, ...DESKTOP.map((m) => m.name), ...MOBIL.map((m) => m.name)];
  if (argv.includes("--list")) { console.log(namen.join("\n")); return; }
  const port = Number(flag("--port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port <1024-65535> ist Pflicht (Port der eigenen Zweitinstanz), es gibt keinen Standardport.");
  const nur = flag("--only")?.split(",");
  const unbekannt = (nur ?? []).filter((n) => !namen.includes(n));
  if (unbekannt.length > 0) throw new Error(`Unbekanntes Motiv ${unbekannt.join(", ")}; bekannt: ${namen.join(", ")}`);
  const dran = namen.filter((n) => !nur || nur.includes(n));

  const haenge = async (): Promise<Cdp> => {
    const c = await attachTo("workspace", port, REPO_NAME);
    if (!c) throw new Error(`Kein Obsidian-Fenster mit dem Vault "${REPO_NAME}" auf Port ${port}.`);
    await requireVisible(c);
    console.log(`Instanz: ${(await bereiteInstanzVor(c, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" })).hinweis}`);
    return c;
  };
  let cdp = await haenge();
  let fehler = 0;
  let mobil = false;
  try {
    const info = await cdp.evaluate<{ basePath: string; configDir: string; lang: string }>(`return { basePath: app.vault.adapter.basePath, configDir: app.vault.configDir, lang: document.documentElement.lang };`);
    // Der Treiber löscht Notizen: nur im Staging-Vault dieses Repos.
    if (realpathSync(info.basePath) !== realpathSync(stagingVaultDir(REPO_NAME))) throw new Error(`Die Instanz zeigt ${info.basePath}, nicht den Staging-Vault ${stagingVaultDir(REPO_NAME)}`);
    vaultDir = info.basePath;
    if (!info.lang.startsWith("en")) throw new Error(`Die Oberfläche steht auf "${info.lang}", die Bilder müssen englisch sein.`);
    requireEigenerBuild(join(vaultDir, info.configDir, "plugins", PLUGIN_ID, "main.js"), join(REPO_ROOT, "main.js"), (m) => console.log(`  ⚠ ${m}`));
    const herkunft = await herkunftAus(cdp, REPO_ROOT, PLUGIN_ID);

    const einrichten = async (): Promise<void> => {
      // „Properties“ aus: die Reparatur trägt den alten Namen als Alias ein, der Block stünde sonst über der Notiz.
      await cdp.evaluate(`for (const [k, v] of [["showRibbon", false], ["readableLineLength", false], ["showInlineTitle", true], ["showViewHeader", false], ["propertiesInDocument", "hidden"]]) app.vault.setConfig(k, v); return true;`);
    };

    for (const name of dran) {
      try {
        const motiv = [...DESKTOP, ...MOBIL].find((m) => m.name === name);
        if (motiv?.mobil && !mobil) {
          await zoom(cdp, 1);
          mobil = true;
          cdp = await mobilEin(cdp, haenge, { dichte: 4, breite: TELEFON.width, hoehe: TELEFON.height });
          await dunkelBereit(cdp, { zoom: 1 });
        }
        await einrichten();
        if (!motiv) { console.log(`  ✓ ${await sequenz(cdp, herkunft)}`); continue; }
        console.log(`  ✓ ${await nimmMotiv(cdp, motiv, { outDir: OUT_DIR, dichte: motiv.mobil ? 4 : 2, herkunft })}`);
      } catch (e) {
        fehler++;
        console.log(`  ✗ ${name}: ${(e as Error).message}`);
        await diagnose(cdp, name);
      }
    }
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(join(OUT_DIR, "stellen.json"), `${JSON.stringify(stellen, null, 2)}\n`);
  } finally {
    if (vaultDir) await wiederherstellen(cdp).catch((e: Error) => { fehler++; console.log(`  ✗ Vault steht nicht wieder: ${e.message}`); });
    if (mobil) await mobilAus(cdp);
    cdp.close();
  }
  if (fehler > 0) throw new Error(`${fehler} Motiv(e) offen`);
  console.log("\nJetzt die Bilder ANSEHEN.");
}

main().then(() => exit(0), (e: Error) => { console.error(e.message); exit(1); });
