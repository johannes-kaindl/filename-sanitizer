# AGENTS.md

Orientierung für KI-Agenten (Claude Code, Codex, …) und Mitwirkende an diesem Repository. Workspace-weite Standards (comply-or-explain): siehe [`../../../workspace/_docs/CONVENTIONS.md`](../../../workspace/_docs/CONVENTIONS.md) (maintainer-lokal, nicht Teil dieses Repos — ignorieren, falls im Klon nicht vorhanden).

**Profil:** `ts-node` · `obsidian-plugin`.

**Stand 2026-12-04: veröffentlicht bis 0.4.0 (2026-12-03, Umzug des Codes ins Kit).** Auf `main` liegen ungetaggt die Befehle am Obsidian-CLI (Linie cli-vertrag, Pin obsidian-kit 0.120.0 und code-kit 0.102.0, Vertrag 1): Gate grün, GUI-Smoke 18 von 18 (Obsidian 1.16.0); am echten CLI mit Vertrag 1 belegt (35 von 35 Aufrufen am Commit `792b071`; Dauermessung mit 3000 Notizen und 300 Umbenennungen an der Vorfassung). Release 0.5.0 liegt beim Dach (Task im Cockpit obsidian-plugins). Offen: die Rückfrage-Gründe `mode`, `link-setting`, `repeat`, angehaltene Automatik, `refused` und `failed` am echten CLI, Sync-Messungen S2 und S4 mit zweitem Gerät, die Einstellungen im schmalen Fenster am iPhone (Cockpit-Tasks). Spec und Plan liegen im Coding-Cockpit (`25_Coding/obsidian-plugins/filename-sanitizer/_SDD/`, CORE-META-14).

## Project character

**Projekt:** `filename-sanitizer` — Obsidian-Plugin, das Dateinamen mit Zeichen, die Sync oder Links ablehnen (`: ? * " < > | \ / # ^ [ ]`), nach einstellbaren Regeln repariert, jede Änderung protokolliert und schreibenden Plugins eine API (`sanitizeName`, `checkName`) anbietet. Es benennt nur mit `app.fileManager.renameFile` um und überschreibt und löscht nie. Autor: Johannes Kaindl.

**Der Code liegt im Kit (Welle 41, 2026-12-03).** Fachlogik, Oberfläche, Texte und Stylesheet des Plugins sind die App `obsidian-kit/src/apps/filename-sanitizer/` (`mountFilenameSanitizer`, `FILENAME_SANITIZER_CSS`), samt Tests unter `obsidian-kit/tests/apps/filename-sanitizer/`; dieses Repo vendort sie nach `src/vendor/kit-app/filename-sanitizer/`. Eigen bleiben Manifest, `src/main.ts` (ruft `mountFilenameSanitizer`, legt die Plugin-API v1 als `plugin.api` ab, `plugin.controller` trägt den Zustand), `styles.css`, Doku, GUI-Smoke, Aufnahmen und Release. **Eine Fachänderung geht so:** im Kit-Arbeitsbaum ändern und testen, Kit-Tag, hier Pin in `tools/kit-sync.json` heben, `sh tools/sync-kit.sh`, `styles.css` nachziehen, Gate, GUI-Smoke. **Am Obsidian-CLI** (ab 1.12.2) liegen `status`, `check`, `repair`, `review-list` und `log` (App: `obsidian/cli.ts`, Plan je Bereich: `core/plan.ts`, `RepairEngine.plan`/`repair`; Vertrag: code-kit `cli-contract`). `repair` schreibt nur, was die Oberfläche ohne Rückfrage schreibt. Die Regeln liegen als reine Funktionen in `code-kit` (`filename-policy`, dazu `matchIgnoreChain`, `exactIgnoreLine`, `createRepeatGuard`, `debouncedByKey`, `affixDiffSegments`), der API-Vertrag in `obsidian-kit` (`pure/filename-sanitizer-source`).

## Architecture principles

**PROF-OBS-03/04 — reiner Kern ohne `obsidian`-Import** gilt in der App (`core/` im Kit); `src/main.ts` ist die einzige eigene Datei hier.

**Vendoring statt Dependency.** Snapshots unter `src/vendor/kit/` (pure), `src/vendor/kit-obsidian/` und `src/vendor/kit-app/filename-sanitizer/`, je mit Herkunfts-Header und `VENDOR.json`. Nie von Hand editieren — Re-Vendoring über `sh tools/sync-kit.sh` (Pins in `tools/kit-sync.json`).

```
src/main.ts                          Klasse extends Plugin: mountFilenameSanitizer, api, controller
src/vendor/kit-app/filename-sanitizer/index.ts    Einstieg der App
  core/                              Entscheidung, Plan, Einstellungen, Protokollform, Plugin-API v1, ViewModels
  obsidian/                          controller, engine (Reparatur), cli, device, log-store, view, settings-tab
  strings.ts · styles.ts             Texte EN/DE, FILENAME_SANITIZER_CSS (Präfix fsan-)
scripts/gui-smoke.ts                 CDP-Treiber (Zweitinstanz), docs/SMOKE.md
scripts/shots.ts                     Aufnahme der README-Bilder (Zweitinstanz), Vertrag docs/images/README.md
fixtures/vault/                      Fixture für den GUI-Smoke
```

## Commands

- `npm run gate` — lint + typecheck + typecheck:test + typecheck:scripts + test + build; Pflicht vor jedem Commit.
- `npm run smoke:gui -- --setup` baut den Staging-Vault, `--abschnitt s7` fährt nur Grundlage, Gerätewert, Startscan und die 245 Karten, `npm run smoke:gui -- --port <Port> [--shots <Ordner>]` fährt den Smoke gegen die Zweitinstanz (Rezept im Dateikopf von `scripts/gui-smoke.ts`).
- `npm run shots -- --setup` und `npm run shots -- --port <Port>` nehmen die README-Bilder in `docs/images/` auf (Zweitinstanz, Rezept im Dateikopf von `scripts/shots.ts`, Vertrag `docs/images/README.md`); `npm run shots:check` prüft den Bild-Standard.
- `sh tools/sync-kit.sh [--check]` — Kit-Vendoring aus `../obsidian-kit` und `../../../libs/code-kit`.
- `node ../../tools/css_baseline/check.mjs styles.css` — CSS-Baseline (sobald es `styles.css` gibt).
- `python3 ../../tools/bibliothek/gate.py --repo filename-sanitizer --liste` — Bibliothek-Gate; ohne eigene Funktionen unter `src` meldet es „nichts gemessen“, das ist hier der Dauerzustand.

## Conventions

- Eigener Code unter `src/` außer `main.ts` trägt die Beweislast; Fachänderungen gehören in die App im Kit.
- Texte und CSS (`fsan-`, nur Theme-Variablen, kein `!important`) liegen in der App; die `styles.css` hier trägt die `*_CSS`-Konstanten wortgleich (`tests/kit-css.test.ts`).
- Keine Lookbehind-RegExp, kein `require()`, kein Import aus `electron`/`fs`/Node-Builtins.
- Vendorte Dateien nie von Hand editieren; `eslint.overrides.mjs` klammert `src/vendor/**` aus.
- Markdown-Dateien: ein Absatz je Zeile (Johannes' Regel seit 2026-09-19).

## Gotchas

- **Bei `alwaysUpdateLinks` aus öffnet `renameFile` je Datei einen Dialog „Update links“, und alle weiteren Aufrufe warten dahinter** (gemessen 2026-11-08, Obsidian 1.15.1). Darum läuft die Automatik nur bei `app.vault.getConfig("alwaysUpdateLinks") === true`, für jede Endung (S5: die Endung ändert am Dialog nichts; gemessen an 1.15.1, seit 2026-12-02 auch die `minAppVersion`), strikt nacheinander und mit Frist von 10000 ms; nach einer abgelaufenen Frist hält sie bis zum nächsten Start an, eine später im Dialog bestätigte Umbenennung wird trotzdem protokolliert und gibt ihren Zielpfad frei.
- **Eine Regeländerung macht Bestand zu Altbestand:** `RepairEngine.policyChanged()` (aus `saveSettings`) und der Start nehmen neu ungültige Namen in den Schnappschuss auf, sobald sich `JSON.stringify(settings.policy)` vom gespeicherten Stand unterscheidet; die Automatik fasst nur neue oder umbenannte Dateien an (Entscheidung 2026-11-08).
- **Ein Name mit `\` ist für Obsidian unsichtbar** (nicht im Index, kein Ereignis); das Plugin kann ihn nicht reparieren.
- **Geräteeigene Werte** (Schalter „Dieses Gerät repariert“, Gerätename, Schnappschuss des Altbestands, Stand der Richtlinie) liegen nur in `app.loadLocalStorage`/`saveLocalStorage`, nie in `data.json`, weil diese mitsynchronisiert wird.
- **Obsidians `saveLocalStorage(key, false)` speichert nichts** (gemessen 2026-11-12, Obsidian 1.15.1: danach liest `loadLocalStorage` `null`; `true` und Text bleiben). Ein Gerätewert, der aus sein kann, wird als Text gespeichert (`on`/`off`, Aufklappzustand `open`/`closed`), nie als Boolean.
- **Typname im Kit:** `FilenameHit` (nicht `Hit`); der API-Fehlertyp im Kit-Barrel heißt `FilenameSanitizerApiError`; `maxBytes` ist gültig bei 0 oder 32 bis 255; ein leerer Name aus dem Plugin löst den Rückfall in `safeFileName` aus.

- **Ein Desktop-Fenster mit 390 px ist kein Handy.** Die Seitenleisten behalten ihre Breite und lassen der Ansicht 22 px (Smoke-Messung 1, 2026-11-08); der Treiber klappt sie vor der 390-px-Messung ein.
- **Ein Popup-Schub endet erst 2 Sekunden nach der letzten Reparatur** (`BURST_MS` in der App, `obsidian/engine.ts`): ein Test, der Popups zählt, wartet die vorige Reparatur ab, sonst zählt sie mit.
- **Der Mock aus dem Kit kennt `Notice.messageEl` und `Setting.infoEl` nicht** (nur `noticeEl`, `descEl`); die Tests setzen `messageEl` selbst, der Code nutzt `descEl`.

## Memory

- 2026-11-08: Bau-Session (Sonnet) setzt Tasks 3 bis 12 um; Deckel 80 Mio. Einheiten.

## Abweichungen von der Leitkonvention

Keine bekannt.
