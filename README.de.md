# Filename Sanitizer

> [🇬🇧 English](README.md) · 🇩🇪 Deutsch

**Repariert Dateinamen, an denen Obsidian Sync oder Links scheitern können, sagt kurz Bescheid, protokolliert seine Änderungen und bietet schreibenden Plugins eine Namens-API.**

[![Lizenz: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE) [![Doku: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](LICENSE-DOCS) ![Plattform](https://img.shields.io/badge/platform-Obsidian%201.16.2%2B%20%C2%B7%20desktop%20%26%20mobile-7c3aed)

LLMs, Skripte und andere Werkzeuge legen Dateien an, deren Namen Zeichen enthalten, die Obsidian Sync am Handy ablehnen kann (`: ? * " < > | # ^ [ ]`) oder die Links brechen. Filename Sanitizer benennt solche Dateien nach festen, einstellbaren Regeln um, lässt die Links mitgehen, protokolliert seine Änderungen mit allem, was beim Finden des Schreibers hilft, und bleibt dir aus dem Weg. In einer Markdown-Notiz hält er den alten Namen als Alias fest, solange du das nicht abschaltest. Er überschreibt und löscht keine deiner Dateien; entfernt werden nur Dateien, die er selbst angelegt hat, etwa Protokolldateien, die älter als die Aufbewahrungszeit sind.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/hero-clip.webp" width="800" alt="Ein Skript legt die Datei „Tacos: Friday?“ an. Nach einigen Sekunden heißt sie „Tacos — Friday“, der Link in der Notiz „Meal plan“ ändert sich mit, und das Plugin meldet die Umbenennung."></p>

<p align="center">Ein Skript legt eine Datei mit riskantem Namen an; nach einem ruhigen Moment wird sie umbenannt, und der Link in deiner Notiz zieht mit. Die Wartezeit von rund 5 s läuft in echter Dauer, aufgenommen am Desktop. Für das automatische Umbenennen muss in Obsidian <b>Dateien &amp; Links → Interne Links automatisch aktualisieren</b> eingeschaltet sein.</p>

## Funktionen

- **Automatische Reparatur nach einer Ruhezeit** — eine neue Datei mit ungültigem Namen wird erst geprüft, wenn sie 5 Sekunden (einstellbar) unverändert blieb, damit ein Schreiber, der noch arbeitet, seine Datei behält. Ordner kommen vor ihrem Inhalt dran.
- **Regeln, die du ändern kannst** — jedes ungültige Zeichen hat eine eigene Ersetzung (`vault-crews: Status` wird `vault-crews — Status`, `12:30` wird `12-30`, `ids[0]` wird `ids(0)`). Auch Leerzeichen und Punkte am Rand, Steuerzeichen und Namen, die leer würden, werden behandelt. Eine Ersetzung, die selbst ungültig ist, wird abgelehnt und benannt.
- **Links gehen mit** — das Plugin benennt mit Obsidians eigenem Dateimanager um, daher werden Links auf die Datei angepasst. Der alte Name bleibt als Alias in der Notiz (abschaltbar). Eine Notiz, die nicht in UTF-8 gespeichert ist, wird ohne Alias umbenannt; das Protokoll nennt den Grund.
- **Nie eine Kollision** — existiert der Zielname mit gleichem Inhalt, bleibt die Datei liegen und wird als Dublette markiert; bei anderem Inhalt wird eine Nummer angehängt (`a — b 2.md`). Dateien über 50 MB werden nicht verglichen; sie bekommen in beiden Fällen eine Nummer. Ein Ordner wird nie zusammengeführt.
- **Prüfliste** — je Vault wählst du zwischen *Automatisch* und *Erst bestätigen*. In *Erst bestätigen* und für alles, was das Plugin nicht von selbst tun darf, zeigt eine Liste mit altem und neuem Namen, was sich ändern würde; du hakst an, ab oder sagst *Immer so lassen*.
- **Vorhandene Namen bleiben unberührt** — beim ersten Start auf einem Gerät wird nichts umbenannt. Bestehende Namen erscheinen in der Prüfliste; nur Namen, die später entstehen, werden automatisch repariert. Das gilt auch, wenn erst eine Regeländerung einen vorhandenen Namen ungültig macht: er kommt in die Prüfliste.
- **Protokoll** — eine `.jsonl`-Datei je Gerät und Monat in einem Ordner deines Vaults, mit Herkunft, Wirkung, Umgebung und gewählten Frontmatter-Feldern; der Anfang des Notiztextes ist optional und vorab aus. Die Ansicht zeigt es neueste zuerst, filterbar nach Gerät, Ordner und Ereignis.
- **Plugin-API für Schreiber** — `app.plugins.plugins["filename-sanitizer"].api` bietet `sanitizeName` und `checkName` (synchron). Plugins, die Dateien schreiben, fragen sie zuerst und fallen ohne sie auf dieselben Standardregeln zurück, über `safeFileName` in `obsidian-kit`.
- **Ein Popup je Schub** — ein Klick öffnet das Protokoll. Abschaltbar.

## Voraussetzungen

- **Obsidian 1.16.2+**, Desktop und Mobil. Auf Handy und Tablet benennt das Plugin vorab nicht um (Schalter *Dieses Gerät repariert*), damit zwei Geräte nicht um dieselbe Datei wetteifern; Einstellungen, Protokoll und API laufen überall.
- **Das automatische Umbenennen braucht die Obsidian-Einstellung *Dateien & Links → Interne Links automatisch aktualisieren* eingeschaltet.** Sonst öffnet Obsidian für jede Datei mit Backlinks einen Dialog, und alle weiteren Umbenennungen warten dahinter. Ist die Einstellung aus, benennt das Plugin nicht von selbst um und füllt die Prüfliste. Es ändert diese Einstellung nie.
- Das Plugin stellt keine Netzwerkanfragen.

## Installation

### Über Obsidians Community-Plugins

Empfohlen: **Einstellungen → Community-Plugins → Durchsuchen**, nach *Filename Sanitizer* suchen, **Installieren**, **Aktivieren**.

### Manuell

Lade `main.js`, `manifest.json` und `styles.css` vom [neuesten Release](https://github.com/johannes-kaindl/filename-sanitizer/releases/latest) herunter, kopiere sie in den Ordner `filename-sanitizer` im Plugin-Ordner deines Vaults (`<Vault>/.obsidian/plugins/`) und schalte das Plugin unter **Einstellungen → Community-Plugins** ein.

### Mit BRAT

Füge `johannes-kaindl/filename-sanitizer` im Plugin BRAT als Beta-Plugin hinzu.

## Benutzung

Beim ersten Einschalten auf einem Gerät wird nichts umbenannt: Namen, die schon gegen die Regeln verstoßen, warten in der Prüfliste. Danach wird eine neue Datei mit ungültigem Namen nach der Ruhezeit repariert, und ein Popup sagt, was geschehen ist.

- **Dateinamen öffnen** (Befehlspalette) öffnet die Ansicht mit den Tabs *Prüfen* und *Protokoll*.
- **Dateinamen jetzt prüfen** durchsucht den Vault erneut. Was das Plugin von selbst umbenennen darf, benennt es dabei sofort um, der Rest kommt in die Prüfliste.
- In der Prüfliste hakst du an, ab oder sagst *Immer so lassen* und drückst dann **N angehakte umbenennen** (N ist die Zahl der angehakten Namen).

Schritt für Schritt: [Erste Schritte](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/getting-started.md).

### Kommandozeile

Das Plugin ergänzt die Kommandozeile von Obsidian um eigene Befehle (dort zuerst einschalten; nötig ist Obsidian ab 1.12.2, also jede Version, auf der dieses Plugin läuft). Aufruf als `obsidian <Befehl>` oder über einen Aufsatz wie `obsidian-shell run -- <Befehl>`. Die Antworten sind englisch.

| Befehl | Parameter | Was er tut |
|---|---|---|
| `filename-sanitizer:status` | | Die Schalter des Plugins, die Länge der Prüfliste und der Protokollordner. |
| `filename-sanitizer:check` | `path=` · `folder=` · `all` (Vorgabe), `limit=` | Nennt die Namen, die gegen die Regeln verstoßen, je mit neuem Namen und ob das Plugin sie umbenennen oder in die Prüfliste legen würde. Schreibt nichts. |
| `filename-sanitizer:repair` | genau eines von `path=` · `folder=` · `all`; `dry-run` | Benennt um, was die App ohne Rückfrage umbenennt. `folder=` meint den Inhalt des Ordners, `path=` nimmt eine Datei. |
| `filename-sanitizer:review-list` | `limit=` | Liest die Prüfliste. Angewendet wird sie in der App. |
| `filename-sanitizer:log` | `limit=`, `device=`, `event=` | Liest das Protokoll, neueste zuerst. `event=` nimmt den Wert, wie ihn das Protokoll speichert: `repariert`, `identisch`, `kollision`, `fehlgeschlagen`, `vorgemerkt`, `bestätigt`, `übersprungen`, `wiederholt`. |
| `filename-sanitizer:name` | `name=` (Pflicht), `kind=file` (Vorgabe) oder `kind=folder` | Macht aus einem Titel einen zulässigen Namen, ohne Datei: die Textantwort ist allein der Name, `format=json` ergänzt `changed` und `hits`. Schreibt nichts, auch keine Protokollzeile. |
| `filename-sanitizer:check-name` | `name=` (Pflicht), `kind=file` (Vorgabe) oder `kind=folder` | Sagt `valid`, oder `invalid` mit den Regeln, gegen die der Name verstößt, ohne Datei. Schreibt nichts. |

Jeder Befehl antwortet als Text oder mit `format=json` als ein JSON-Objekt (hier auf mehrere Zeilen verteilt und gekürzt). Lies die Antwort, nicht den Exit-Code. Setze Namen, die deine Shell auflösen würde, in Anführungszeichen.

Ein Name, der schon vor der Bestandsaufnahme da war, wartet auf eine Prüfung:

```console
$ obsidian filename-sanitizer:check folder=inbox
1 name in folder inbox breaks the file name rules: 0 the plugin would rename, 1 for a review.
inbox/What?.md: left for a review, the name was there before the plugin took stock of the vault (proposed inbox/What.md)
```

Ein neuer Name in einem Ordner, dessen eigener Name älter und auch ungültig ist: Die Datei wird umbenannt, der Ordner außerhalb des Bereichs bleibt und steht in `data.outside_scope`.

```console
$ obsidian filename-sanitizer:repair "folder=Old?/sub" format=json
{"contract":1,"ok":true,"command":"filename-sanitizer:repair","effect":"changed",
 "paths":["Old?/sub/Fresh.md", "Filename Sanitizer/Log/Desktop-1654-2026-12.jsonl"],
 "data":{"renamed":[{"from": "Old?/sub/Fresh?.md", "to": "Old?/sub/Fresh.md"}],"outside_scope":["Old?"],"linked_from":2, …}}
```

Braucht jeder Fall eine Prüfung, benennt `repair` nichts um und sagt das:

```console
$ obsidian filename-sanitizer:repair all format=json
{"contract":1,"ok":false,"command":"filename-sanitizer:repair",
 "error":{"code":"needs-review","message":"every name in the whole vault that could be repaired needs a review in the app (3): nothing was renamed", …},
 "needs_review":["Old?", "Linker|.md", "inbox/What?.md"], …}
```

Was `repair` tut und was nicht:

- Es benennt nur um, wo die App es ohne Rückfrage täte. Namen von vor dem ersten Start, *Erst bestätigen*, ein Gerät, das nicht repariert, ausgeschaltetes *Interne Links automatisch aktualisieren*, immer wiederkehrende Namen, Dubletten und eine angehaltene Automatik bleiben, wie sie sind, und stehen in `needs_review`. Ein falsch benannter Ordner oberhalb deines Bereichs wird ebenfalls nicht umbenannt; er steht in `data.outside_scope`. `dry-run` zeigt den Plan und schreibt nichts.
- `paths` nennt die umbenannten Dateien und Ordner unter ihren neuen Namen und die Protokolldatei. Eine umbenannte Markdown-Notiz bekommt außerdem den alten Namen als Alias, wenn die Einstellung an ist, und die App zeigt ihr gewohntes Popup.
- Obsidian passt Links in anderen Notizen an; diese Notizen stehen nicht in `paths`. `data.linked_from` zählt die Notizen, die auf das Umbenannte verwiesen. Obsidian kann auch weitere Links umschreiben: Bekommt eine zweite Datei denselben Namen, kann ein vorhandener kurzer Link einen längeren Pfad bekommen.
- Die automatische Reparatur läuft weiter. Ein neuer ungültiger Name außerhalb deines Bereichs, auch eine Notiz, deren Link gerade umgeschrieben wurde, wird nach der Ruhezeit repariert, wie ohnehin. Im Alltag repariert die App neue Namen also von selbst; `repair` ist dafür da, es sofort und in einem gewählten Bereich zu tun.

## Konfiguration

Einstellungen → Filename Sanitizer. Zuerst kommt die Hilfe, dann die *Übersicht*, ein Menü, das zu den Abschnitten weiter unten auf derselben Seite springt.

- **Reparatur** — Betriebsart (*Automatisch* oder *Erst bestätigen*), *Dieses Gerät repariert* (an auf Desktops, aus auf Handy und Tablet, nur auf dem Gerät gespeichert), das Popup nach Reparaturen und der alte Name als Alias (nur Markdown-Notizen).
- **Ausnahmen** — Pfade, die nie repariert werden: ein Textfeld mit einem Muster je Zeile, geschrieben wie eine Zeile einer `.gitignore`. Unter dem Feld steht, wie viele Pfade die Muster zusammen treffen und welche Muster unbrauchbar sind.
- **Ersetzungen** — was jedes ungültige Zeichen ersetzt; leer entfernt es. Eine Ersetzung, die selbst ungültig ist, wird abgelehnt.
- **Protokoll** — welche Felder in jede Protokollzeile kommen.
- **Ablage** — Protokollordner (vorab `Filename Sanitizer/Log`), Gerätename und Aufbewahrung in Monaten (vorab 12, 0 behält alles).
- **Darstellung** — *Aufbau der Einstellungen*: *Menü mit Sprungmarken* (Vorgabe), *Unterseiten* (eine Seite je Bereich) oder *Alles auf einer Seite* (alle Abschnitte ohne Menü).
- **Erweitert** — Ruhezeit (vorab 5000 ms), zusätzliche ungültige Zeichen und eine größte Namenslänge in Bytes.

<a href="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/thumbs/settings.png" width="380" alt="Der Anfang der Einstellungsseite: die Hilfe-Zeile, darunter das Menü Overview mit je einer Zeile für Repair, Exceptions, Replacements, Log, Storage, Appearance und Advanced, jede mit einem Pfeil nach unten"></a><br><sub>Der Anfang der Einstellungsseite; jede Zeile des Menüs springt zu ihrem Abschnitt darunter (Klick für die volle Größe)</sub>

## Funktionsweise

Das Plugin beobachtet neue und umbenannte Dateien. Eine Datei wird erst geprüft, wenn sie die Ruhezeit lang unverändert blieb, eine Umbenennung nach der anderen, Ordner vor ihrem Inhalt. Beim Start von Obsidian und mit *Dateinamen jetzt prüfen* geht das Plugin den ganzen Vault sofort durch, ohne die Ruhezeit abzuwarten. Es benennt mit Obsidians eigenem Dateimanager um, daher gehen Links auf die Datei mit, und schreibt eine Zeile ins Protokoll. Lässt sich das Protokoll nicht schreiben, benennt es trotzdem um. Ein vorhandener Name wird nie überschrieben: bei gleichem Inhalt bleibt die Datei als markierte Dublette liegen, bei anderem Inhalt bekommt sie eine Nummer. Keine deiner Dateien wird gelöscht; Protokolldateien, die älter als die Aufbewahrungszeit sind, werden endgültig entfernt.

<img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/review.png" alt="Die Prüfliste mit vier Dateinamen, die einen Blick brauchen: jede Karte zeigt den Grund Existing name, den Namen mit den zu ändernden Zeichen markiert und die Knöpfe Include, Skip und Always keep" width="600">

Was das Plugin nicht allein tun darf, geht in die Prüfliste: Namen, die vor dem ersten Start auf einem Gerät bestanden oder erst durch eine Regeländerung ungültig wurden, Namen, die immer wiederkommen, alle Namen auf einem Gerät, das nicht repariert, und alle Namen, solange in Obsidian „Interne Links automatisch aktualisieren“ aus ist.

<img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/log.png" alt="Der Protokoll-Tab mit vier Umbenennungen, neueste zuerst, jede mit altem und neuem Namen und den angewandten Regeln, darüber die Filter für Gerät, Ereignis und Ordner" width="600">

### Grenzen

- **Das automatische Umbenennen braucht die Obsidian-Einstellung *Dateien & Links → Interne Links automatisch aktualisieren* eingeschaltet.** Sonst öffnet Obsidian für jede Datei mit Backlinks einen Dialog, und alle weiteren Umbenennungen warten dahinter. Ist die Einstellung aus, benennt das Plugin nicht von selbst um und füllt die Prüfliste. Es ändert diese Einstellung nie.
- Ein Name mit Rückwärts-Schrägstrich (`\`) ist für Obsidian unsichtbar (nicht im Index, kein Ereignis); das Plugin kann ihn nicht reparieren.
- Dateien jeder Endung werden automatisch umbenannt, solange in Obsidian „Interne Links automatisch aktualisieren“ an ist.
- Ob Obsidian Sync jedes Zeichen der Standardtabelle auf jedem Gerät annimmt, wie genau ein Rennen zweier Desktops ausgeht und ob Sync die Protokolldatei mitnimmt, lässt sich nur an einem echten Konto messen; siehe [Fehlersuche](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/troubleshooting.md).

## Dokumentation

- [Dokumentationsübersicht](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/README.md) — alle Anleitungen an einem Ort.
- [Erste Schritte](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/getting-started.md) — was nach dem Einschalten geschieht und wie du Prüfliste und Protokoll benutzt.
- [Fehlersuche](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/troubleshooting.md) — warum eine Datei nicht umbenannt wurde, warum das Plugin nicht gestartet ist und was es nicht kann.

## Lizenz

Code: AGPL-3.0-or-later ([LICENSE](LICENSE)). Dokumentation: CC BY-SA 4.0 ([LICENSE-DOCS](LICENSE-DOCS)). Dual-License-Option: [LICENSING.md](LICENSING.md).
