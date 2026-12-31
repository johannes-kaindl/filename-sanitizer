// vendored from obsidian-kit@0.174.0, src/apps/filename-sanitizer/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Filename Sanitizer als App im Kit: repariert Dateinamen, die Sync oder Links ablehnen, protokolliert jede Änderung und trägt die Plugin-API v1.
 *  Das Plugin im Repo trägt nur Manifest, `main.ts` (Klasse `extends Plugin`, ruft `mountFilenameSanitizer`, legt `api` aus dem Controller an) und `styles.css` (Kit-Bausteine plus `FILENAME_SANITIZER_CSS`).
 *  Kein Export über das Haupt-Barrel; vendort wird `src/apps/filename-sanitizer/` über `tools/kit-sync` nach `src/vendor/kit-app/filename-sanitizer/`. `FILENAME_SANITIZER_CSS` steht in `./styles` und wird bewusst nicht re-exportiert (sonst läge das CSS doppelt in `main.js`). */
import type { Plugin } from "obsidian";
import { initPluginLanguage } from "../../kit-obsidian/plugin-language";
import { FILENAME_SANITIZER_STRINGS, START_OVER } from "./strings";
import { SanitizerController } from "./obsidian/controller";
import { watchExternalSettings } from "../../kit-obsidian/external-settings";

export { FILENAME_SANITIZER_STRINGS, FILENAME_SANITIZER_STRINGS_EN, FILENAME_SANITIZER_STRINGS_DE } from "./strings";
export { SanitizerController } from "./obsidian/controller";

/** Registriert Texte, Einstellungen, API, Motor, Ansicht, Befehle und Einstellungs-Tab; die Abmeldung hängt an `plugin.register`.
 *  Rückgabe ist der Controller (Zustand und Abläufe) für `main.ts`, Verdrahtungstest und GUI-Smoke. Aufrufort: `onload`. */
export async function mountFilenameSanitizer(plugin: Plugin): Promise<SanitizerController> {
  // Die Sprache vor jedem sichtbaren Text: Obsidian liest Befehlsnamen nur beim Registrieren.
  initPluginLanguage({ strings: FILENAME_SANITIZER_STRINGS });
  const controller = new SanitizerController(plugin);
  // Vor dem ersten loadData: Sync vom anderen Gerät neu einlesen (Kit `external-settings`).
  const external = watchExternalSettings(plugin, () => controller.settings, (data) => { controller.reloadSettings(data); }, { startOver: START_OVER });
  await external.start(async () => {
    await controller.load();
    // Auch nach einem Warten: `main.ts` liest `api` schon am Ende von `onload`.
    Object.assign(plugin, { api: controller.api });
    plugin.register(() => { controller.unload(); });
  });
  return controller;
}
