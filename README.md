# Filename Sanitizer

> 🇬🇧 English · [🇩🇪 Deutsch](README.de.md)

**Repairs file names that Obsidian Sync or links may reject, tells you briefly, keeps a log of its changes and offers writing plugins a name API.**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](LICENSE-DOCS) ![Platform](https://img.shields.io/badge/platform-Obsidian%201.16.2%2B%20%C2%B7%20desktop%20%26%20mobile-7c3aed)

LLMs, scripts and other tools create files whose names contain characters that Obsidian Sync on a phone may refuse (`: ? * " < > | # ^ [ ]`), or that break links. Filename Sanitizer renames such files by fixed, adjustable rules, lets links follow, logs its changes with everything that helps you find the writer, and stays out of your way. In a Markdown note it keeps the old name as an alias, unless you switch that off. It never overwrites or deletes a file of yours; it removes only files of its own, such as log files older than the retention time.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/hero-clip.webp" width="800" alt="A script adds the file “Tacos: Friday?”. After a few seconds it is renamed to “Tacos — Friday”, the link in the note “Meal plan” changes with it, and the plugin reports the rename."></p>

<p align="center">A script adds a file with a risky name; after a quiet moment it is renamed and the link in your note follows. The wait of about 5 s is shown at its real length, recorded on desktop. Automatic renaming needs Obsidian’s <b>Files and links → Automatically update internal links</b> turned on.</p>

## Features

- **Automatic repair after a quiet time** — a new file with an invalid name is checked only after it has not changed for 5 seconds (adjustable), so a writer that is still working keeps its file. Folders are repaired before their contents.
- **Rules you can change** — each invalid character has its own replacement (`vault-crews: Status` becomes `vault-crews — Status`, `12:30` becomes `12-30`, `ids[0]` becomes `ids(0)`). Leading and trailing spaces and dots, control characters and names that would end up empty are handled as well. A replacement that is itself invalid is refused and named.
- **Links go with the file** — the plugin renames with Obsidian's own file manager, so links to the file are updated. The old name is kept as an alias in the note (switchable). A note that is not stored as UTF-8 is renamed without an alias; the log says why.
- **Never a collision** — if the target name exists with identical content, the file stays and is marked as a duplicate; with different content a number is appended (`a — b 2.md`). Files over 50 MB are not compared; they get a number in both cases. A folder is never merged.
- **Review list** — choose per vault between *Automatic* and *Review first*. In *Review first*, and for everything the plugin must not do on its own, a list with old and new name shows what would change; you tick, untick or say *Always keep*.
- **Existing names stay untouched** — at the first start on a device nothing is renamed. Names that already exist appear in the review list; only names that appear later are repaired automatically. The same holds when a change of the rules makes an existing name invalid: it goes to the review list.
- **Log** — one `.jsonl` file per device and month in a folder of your vault, with origin, effect, environment and chosen front matter fields; the start of the note text is optional and off by default. The view shows it newest first, filterable by device, folder and event.
- **Plugin API for writers** — `app.plugins.plugins["filename-sanitizer"].api` offers `sanitizeName` and `checkName` (synchronous). Plugins that write files ask it first and fall back to the same default rules without it, through `safeFileName` in `obsidian-kit`.
- **One notice per batch** — a click opens the log. It can be switched off.

## Requirements

- **Obsidian 1.16.2+**, desktop and mobile. On phones and tablets the plugin does not rename by default (switch *This device repairs*), so two devices never race for the same file; settings, log and API work everywhere.
- **Automatic renaming needs the Obsidian setting *Files and links → Automatically update internal links* on.** Otherwise Obsidian opens a dialog for every file that has backlinks and all further renames wait behind it. With the setting off the plugin renames nothing on its own and fills the review list. It never changes that setting.
- The plugin makes no network requests.

## Install

### From Obsidian's Community plugins browser

Recommended: **Settings → Community plugins → Browse**, search for *Filename Sanitizer*, **Install**, **Enable**.

### Manually

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/johannes-kaindl/filename-sanitizer/releases/latest), copy them into the folder `filename-sanitizer` inside your vault's plugin folder (`<vault>/.obsidian/plugins/`) and enable the plugin under **Settings → Community plugins**.

### With BRAT

Add `johannes-kaindl/filename-sanitizer` as a beta plugin in the BRAT plugin.

## Usage

The first time you enable the plugin on a device nothing is renamed: names that already break the rules wait in the review list. From then on a new file with an invalid name is repaired after the quiet time and a notice says what happened.

- **Open file names** (command palette) opens the view with the tabs *Review* and *Log*.
- **Check file names now** scans the vault again. It renames at once what the plugin may rename on its own and puts the rest on the review list.
- In the review list you tick, untick or say *Always keep*, then press **Rename N ticked** (N is the number of ticked names).

Step by step: [Getting started](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/getting-started.md).

### Command line

The plugin adds its own commands to the Obsidian command line interface (switch it on in Obsidian first; it needs Obsidian 1.12.2 or newer, which every version this plugin runs on is). Call them as `obsidian <command>`, or through a wrapper such as `obsidian-shell run -- <command>`.

| Command | Parameters | What it does |
|---|---|---|
| `filename-sanitizer:status` | | The switches of the plugin, the length of the review list and the log folder. |
| `filename-sanitizer:check` | `path=` · `folder=` · `all` (default), `limit=` | Lists the names that break the rules, each with the new name and whether the plugin would rename it or leave it for a review. Writes nothing. |
| `filename-sanitizer:repair` | exactly one of `path=` · `folder=` · `all`; `dry-run` | Renames what the app would rename without asking. `folder=` means what is inside that folder, `path=` takes one file. |
| `filename-sanitizer:review-list` | `limit=` | Reads the review list. Applying it stays in the app. |
| `filename-sanitizer:log` | `limit=`, `device=`, `event=` | Reads the log, newest first. `event=` takes the value as the log stores it: `repariert`, `identisch`, `kollision`, `fehlgeschlagen`, `vorgemerkt`, `bestätigt`, `übersprungen`, `wiederholt`. |
| `filename-sanitizer:name` | `name=` (required), `kind=file` (default) or `kind=folder` | Turns a title into an allowed name, without a file: the text answer is the name alone, `format=json` adds `changed` and `hits`. Writes nothing, not even a log line. |
| `filename-sanitizer:check-name` | `name=` (required), `kind=file` (default) or `kind=folder` | Says `valid`, or `invalid` with the rules the name breaks, without a file. Writes nothing. |

Every command answers in text, or with `format=json` as one JSON object (shown here on several lines and shortened). Read the answer, not the exit code. Quote names that your shell would expand.

A name that was there before the plugin took stock of the vault waits for a review:

```console
$ obsidian filename-sanitizer:check folder=inbox
1 name in folder inbox breaks the file name rules: 0 the plugin would rename, 1 for a review.
inbox/What?.md: left for a review, the name was there before the plugin took stock of the vault (proposed inbox/What.md)
```

A new name in a folder whose own name is older and also invalid: the file is renamed, the folder outside the scope stays and is named in `data.outside_scope`.

```console
$ obsidian filename-sanitizer:repair "folder=Old?/sub" format=json
{"contract":1,"ok":true,"command":"filename-sanitizer:repair","effect":"changed",
 "paths":["Old?/sub/Fresh.md", "Filename Sanitizer/Log/Desktop-1654-2026-12.jsonl"],
 "data":{"renamed":[{"from": "Old?/sub/Fresh?.md", "to": "Old?/sub/Fresh.md"}],"outside_scope":["Old?"],"linked_from":2, …}}
```

If every case needs a review, `repair` renames nothing and says so:

```console
$ obsidian filename-sanitizer:repair all format=json
{"contract":1,"ok":false,"command":"filename-sanitizer:repair",
 "error":{"code":"needs-review","message":"every name in the whole vault that could be repaired needs a review in the app (3): nothing was renamed", …},
 "needs_review":["Old?", "Linker|.md", "inbox/What?.md"], …}
```

What `repair` does and does not do:

- It renames a name only where the app would do it without asking. Names that existed before the first start, *Review first*, a device that does not repair, *Automatically update internal links* off, names that keep coming back, duplicates and a paused automatic repair stay as they are and are listed in `needs_review`. A badly named folder above your scope is not renamed either; it is listed in `data.outside_scope`. `dry-run` shows the plan and writes nothing.
- `paths` names the renamed files and folders under their new names and the log file. A renamed Markdown note also gets its old name as an alias, if that setting is on, and the app shows its usual notice.
- Obsidian updates links in other notes; those notes are not in `paths`. `data.linked_from` counts the notes that linked to what was renamed. Obsidian can rewrite further links too: when a second file gets the same name, an existing short link may get a longer path.
- The automatic repair keeps running. A new invalid name outside your scope, including a note whose link was just rewritten, is still repaired after the quiet time, as it would be anyway. In everyday use the app therefore repairs new names by itself, and `repair` is for doing it now, within a scope you choose.

## Configuration

Settings → Filename Sanitizer. Help comes first, then *Overview*, a menu that jumps to the sections further down on the same page.

- **Repair** — mode (*Automatic* or *Review first*), *This device repairs* (on for desktops, off for phones and tablets, stored on the device only), the notice after repairs and the old name as an alias (Markdown notes only).
- **Exceptions** — paths that are never repaired: a text field with one pattern per line, written like a line of a `.gitignore`. Below the field you see how many paths the patterns match in total and which patterns cannot be used.
- **Replacements** — what replaces each invalid character; empty removes it. A replacement that is itself invalid is refused.
- **Log** — which fields go into each log line.
- **Storage** — log folder (default `Filename Sanitizer/Log`), device name and retention in months (default 12, 0 keeps everything).
- **Appearance** — *Settings layout*: *Jump menu* (default), *Subpages* (one page per area) or *Single page* (all sections without the menu).
- **Advanced** — quiet time (default 5000 ms), additional invalid characters and a maximum name length in bytes.

<a href="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/thumbs/settings.png" width="380" alt="The top of the settings page: the Help row, then the Overview menu with one row each for Repair, Exceptions, Replacements, Log, Storage, Appearance and Advanced, each with an arrow pointing down"></a><br><sub>The top of the settings page; each row of the menu jumps to its section below (click for full size)</sub>

## How it works

The plugin watches for new and renamed files. A file is checked only after it has not changed for the quiet time, one rename at a time, folders before their contents. When Obsidian starts and with *Check file names now*, the plugin goes through the whole vault at once, without waiting for the quiet time. It renames with Obsidian's own file manager, so links to the file follow, and writes one line to the log. If the log cannot be written, the rename still takes place. A name that exists is never overwritten: identical content leaves the file as a marked duplicate, different content gets a number. No file of yours is deleted; log files older than the retention time are removed for good.

<img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/review.png" alt="The review list with four file names that need a look: each card shows the reason Existing name, the old name with the changed characters marked in the new name, and the buttons Include, Skip and Always keep" width="600">

What the plugin must not do alone goes to the review list: names that existed before the first start on a device or became invalid through a change of the rules, names that keep coming back, all names on a device that does not repair, and all names while Obsidian's *Automatically update internal links* is off.

<img src="https://raw.githubusercontent.com/johannes-kaindl/filename-sanitizer/main/docs/images/log.png" alt="The log tab listing four renames newest first, each with the old and the new name and the rules that applied, above the filters for device, event and folder" width="600">

### Limits

- **Automatic renaming needs the Obsidian setting *Files and links → Automatically update internal links* on.** Otherwise Obsidian opens a dialog for every file that has backlinks and all further renames wait behind it. With the setting off the plugin renames nothing on its own and fills the review list. It never changes that setting.
- A name containing a backslash (`\`) is invisible to Obsidian (not in its index, no event); the plugin cannot repair it.
- Files of every extension are renamed automatically, as long as *Automatically update internal links* is on.
- Whether Obsidian Sync accepts every character of the default table on every device, the exact behaviour of a race between two desktops and whether Sync carries the log file are measured on a real account only; see [troubleshooting](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/troubleshooting.md).

## Documentation

- [Documentation index](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/README.md) — all guides in one place.
- [Getting started](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/getting-started.md) — what happens after you enable the plugin, and how to use the review list and the log.
- [Troubleshooting](https://github.com/johannes-kaindl/filename-sanitizer/blob/main/docs/troubleshooting.md) — why a file was not renamed, why the plugin did not start, and what it cannot do.

## License

Code: AGPL-3.0-or-later ([LICENSE](LICENSE)). Documentation: CC BY-SA 4.0 ([LICENSE-DOCS](LICENSE-DOCS)). Dual-license option: [LICENSING.md](LICENSING.md).
