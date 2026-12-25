# Aufnahme-Vertrag — README-Bilder

Was jedes Bild zeigen **muss**, damit es seinen Platz in der README verdient. Der Vertrag steht vor der Aufnahme fest; ein Bild, das ihn nicht erfüllt, wird neu aufgenommen oder fällt mit Begründung heraus.

Erzeugt von `scripts/shots.ts` (`npm run shots`), geprüft von `npm run shots:check` gegen den workspace-weiten Bild-Standard.

## Bilder

| Datei | Klasse | referenziert von | muss zeigen |
|---|---|---|---|
| `hero-clip.webp` | hero-video (800) | README-Kopf, beide Sprachen, mit Unterschrift darunter | Der README-Clip aus clipwerk (`plugins/filename-sanitizer`, gebaut mit `bin/plugin-stueck filename-sanitizer`) aus der Sequenz `reparatur` (§ Store listing; Aufnahme-Commit `77ccd20`, Obsidian 1.16.2): die Notiz **Meal plan** mit Link, `Tacos: Friday?` erscheint, Datei und Link werden zu `Tacos — Friday`, die Meldung. Jede Handlung wird vorher angesagt, die Wartezeit läuft in gemessener Dauer. 1280 px breit, animiertes WebP. Nicht von `npm run shots` aufgenommen. |
| `review.png` | feature (820) | „How it works“ | Die Prüfliste allein mit den vier Altbestand-Namen: alter Name, neuer Name mit markierten Änderungen, Grund „Existing name“, Haken, Knopf „Rename 4 ticked“. |
| `log.png` | feature (820) | „How it works“ | Den Tab *Log* mit den Reparaturen, neueste zuerst, und den Filtern für Gerät, Ordner und Ereignis. |
| `settings.png` | detail (380, verlinkt auf Vollauflösung) | „Configuration“ | Der Anfang der Einstellungsseite im Auslieferungszustand (*Settings layout* auf *Jump menu*): Hilfe-Zeile zuerst, darunter die Gruppe *Overview* mit je einer Zeile samt Pfeil nach unten für *Repair* (mit dem Kurzwert *Automatic*), *Exceptions*, *Replacements*, *Log*, *Storage*, *Appearance* und *Advanced*. Das Bild endet unter dieser Gruppe; die Abschnitte darunter gehören nicht hinein. |

## Fixture

`fixtures/vault/` ist der Vault des GUI-Smoke und zugleich Grundlage dieser Aufnahmen. Die Schau-Namen stehen als Konstanten in `scripts/shots.ts` (`ALTBESTAND`, `NEU`, `GUELTIG`) und werden zur Laufzeit geschrieben: so bleibt die Zählung des Smoke unberührt.

**Alle Inhalte sind generisch und englisch.** Keine echten Personen, Firmen oder Zahlen. `README.md` ist die kanonische Fassung, `README.de.md` bettet dieselben Bilder ein.

## Reproduktion

```bash
npm run build
npm run shots -- --setup        # Staging-Vault aus dem Fixture bauen
# Zweitinstanz mit eigenem Profil und Port starten (Rezept im Kopf von scripts/shots.ts)
npm run shots -- --port <Port>  # alle drei Bilder in einem Lauf
npm run shots:check             # Bild-Standard
```

## Store listing

The pictures for the Obsidian store and the README clip are composed in clipwerk (`plugins/filename-sanitizer`) from recordings of this repo, made by `scripts/listing.ts` (`npm run listing`). It never touches the images in `docs/images/`; the README clip `hero-clip.webp` is copied there by hand from clipwerk’s output. The output (`out/listing/`) is not tracked; next to each picture lies a JSON file with its size, the font size of the main spot, commit, versions and date, and `stellen.json` holds where the lines sit in each picture.

State: default theme in dark, no ribbon, no tab title bar, no status bar, the *Properties* block hidden (the repair adds the old name as an alias). Desktop at 200 % zoom (sequence 150 %), phone in Obsidian's mobile emulation at 440 × 956. The example names live in `fixture/listing/notes.json`, not as files, because `:` and `?` cannot be checked out on Windows. The driver writes them into the staging vault and restores the fixture notes at the end.

| Recording | Must show | The run fails if |
|---|---|---|
| `reparatur/` | Sequence: `Meal plan` with a link, `Tacos: Friday?` appears, file and link become `Tacos — Friday`, the notice. Default quiet time; the waiting time is measured (`herkunft.wartezeit_ms`, `meldung_ms`). | the file or the link keeps the old name, or no notice comes |
| `ergebnis` | Explorer with three names the plugin just repaired, next to `Meal plan` with the new link | a name or the link is not repaired |
| `vorher`, `nachher` | A note with the link and, below it, the linked note embedded with its file name as title; before and after confirming the rename | the link does not point to the file, before or after, or the embed does not fit |
| `pruefliste` | Three existing names in the review list, button *Rename 3 ticked* | the count differs, something is cut off or a file was renamed |
| `pruefliste-mobil` | Phone: two existing names, the warning that this device does not repair, button disabled | the warning is missing, the button works or a file was renamed |
| `liste-vorher-mobil` | Phone: file list with the old names | a file was renamed |
| `repair-mobil` | Phone: section *Repair* of the settings page with *This device repairs* off | the switch is on |

Nothing on the phone renames a file; the driver does not switch *This device repairs* on.

The README caption under the clip names the measured waiting time, says that this is on desktop, and that Obsidian's setting *Files and links → Automatically update internal links* has to be on.

```bash
npm run build && npm run shots -- --setup
npm run listing -- --port <port>                    # everything; --only reparatur for a selection
```
