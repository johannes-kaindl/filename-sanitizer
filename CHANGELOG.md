# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (without a `v` prefix).

## [Unreleased]

## [0.8.1] — 2026-12-31

### Fixed

- After starting over with a damaged `data.json`, nothing is renamed by itself and no log is deleted: the mode is “Review first” and the log is kept until you change that. The notice says what starting over costs.
- “Rename” in the review list unlocks as soon as Obsidian’s link setting or the switch for this device is on, without a new check. Its number no longer counts duplicates.
- The old name of a file, kept as an alias, is only text in the note.
- A command line action that changes settings answers `failed` when `data.json` could not be written.

## [0.8.0] — 2026-12-25

### Added

- The settings page has a menu to jump to a section, and the row “Settings layout”.

### Changed

- If `data.json` is there but cannot be read (damaged or half synced), the plugin does not start. Until now it started with default settings, which rename files. The file stays as it is. A notice names it and offers “Start over with default settings”, which keeps the damaged file under another name. As soon as a readable version arrives, for example from Obsidian Sync, the plugin starts by itself.

### Fixed

- If Obsidian saves an open note at the moment the plugin writes into it, for example because you switch to another note, the old name kept as an alias is no longer lost. Until now it could be missing from the note although it had been reported as done.
- A note that is not stored as UTF-8 text, for example in Latin-1, is no longer changed, and the message says why. Until now adding the alias replaced its umlauts and other special characters for good.
- An exception with many `*` no longer blocks the window.
- If a settings change cannot be saved, for example on a full disk, a notice says so. Until now it was lost without a message when Obsidian closed.
- Command line: a control character in an answer can no longer clear the terminal or cover earlier lines.

## [0.7.5] — 2026-12-23

### Fixed

- Docs: the README names Obsidian 1.16.2 as the minimum version.

## [0.7.4] — 2026-12-23

### Changed

- Requires Obsidian 1.16.2 or later.

### Fixed

- Docs: the README and security policy now say that log files older than the retention time are deleted for good; the plugin no longer claims it never deletes a file.

## [0.7.3] — 2026-12-22

### Changed

- README: install from Community plugins first; settings screenshot updated.
- Internal: updated the vendored obsidian-kit and code-kit modules.

## [0.7.2] — 2026-12-22

### Changed

- README: the settings section matches the subpages.

## [0.7.1] — 2026-12-13

### Fixed

- No stray divider line above the first row of the Repair settings page on phones.

## [0.7.0] — 2026-12-11

### Added

- Two new command line commands judge a name without touching a file: `filename-sanitizer:name name="<title>"` returns an allowed file name for a title, and `filename-sanitizer:check-name name="<name>"` says whether a name is allowed and which rules it breaks. Both take `kind=file|folder` and write nothing.
- The help line at the top of the settings has a “Request a feature” button that opens a new issue on GitHub.

### Changed

- Kit pins move to obsidian-kit 0.149.0 and code-kit 0.123.0.

## [0.6.1] — 2026-12-10

### Fixed

- When the log cannot be read, the Log tab now shows the error instead of an empty log.

## [0.6.0] — 2026-12-06

### Changed

- The settings page is now an overview with sections (Repair, Exceptions, Replacements, Log, Storage, Advanced) and a help line on top. Exceptions are a list of rows you can add to and remove from; the collapsible groups are gone. Stored values keep working; no keys change.

## [0.5.0] — 2026-12-05

### Added

- Commands at the Obsidian command line interface (Obsidian 1.12.2 and newer): `filename-sanitizer:status`, `filename-sanitizer:check` (lists names that break the rules, in one file, a folder or the whole vault, and writes nothing), `filename-sanitizer:repair` (renames, in the scope you name, only what the app would rename without asking and names everything else; `dry-run` shows the plan), `filename-sanitizer:review-list` and `filename-sanitizer:log`. Renames made this way appear in the log with the trigger `cli`. Applying the review list stays in the app.

### Changed

- Kit pins move to obsidian-kit 0.126.0 and code-kit 0.105.0 (command line contract 1). An error answer at the command line always follows the answer contract (a command that only changes plugin state says so, and no change is claimed without a path).
- The name of this device is now stored as soon as the plugin loads (and again right after you clear it), not only when it is first needed.

## [0.4.0] — 2026-12-03

### Changed

- The code of the plugin now comes from the shared kit (obsidian-kit app `filename-sanitizer`, obsidian-kit 0.117.0 and code-kit 0.97.0); the repair behaves as before, and the plugin API v1 is unchanged.

### Fixed

- In the settings, the folded groups and the link-update warning now have the same inner spacing as the rows around them instead of sitting at the edge of the card.

## [0.3.0] — 2026-12-02

### Changed

- The command that opens the view is now called **Open file names** (DE „Dateinamen öffnen“), after the view’s title (before: *Open review and log*). Its id and your hotkey stay.
- **Obsidian 1.15.1 or newer is required** (before: 1.15.0). The Kit pins move to obsidian-kit 0.116.0 and code-kit 0.97.0; the styles carry the current hub and review-list blocks of the kit.

## [0.2.0] — 2026-12-01

### Changed

- Kit pins move to obsidian-kit 0.115.0 and code-kit 0.96.0. On a phone, each button of the review switch now offers a touch target of at least 44 px.
- Shared kit helpers replace private ones (no change in behaviour): the log is written and read with code-kit `jsonl` (a log written by a Windows editor or ending in a cut-off line still reads), the values of this device with obsidian-kit `createDeviceStore` under the same keys, the notice of a burst waits with code-kit `debounced`, the review opens a file with `openNote`, and the language is set with `initPluginLanguage`.
- Kit pins move to obsidian-kit 0.111.0 and code-kit 0.91.1 (before: 0.102.0 and 0.82.0); the styles carry the current hub and review-list blocks of the kit. Private helpers give way to the kit: settings are read with `validateSettings` (a broken entry in the list of front matter keys now drops only that entry instead of the whole list), the rename deadline uses `withTimeout`, the content comparison `bytesEqual`, the log folder is made with `ensureDir`, paths are split with `baseName`, `splitFileName` and `vaultDirname`, the log filter by folder uses `isInFolder`. No other change in behaviour.

## [0.1.2] — 2026-11-15

### Changed

- The strikethrough and underline colours of the name comparison in the review list are mixed a little further towards the text colour so they keep their contrast on the editor background.

### Fixed

- A rename that was rejected only after the 10-second limit (the target name got taken meanwhile, or the *Update links* dialog was cancelled) is now written to the log, and the file appears in the review list as *stalled* instead of staying unnoticed until the next start.

## [0.1.1] — 2026-11-12

### Added

- The log now records *Confirmed* when you rename from the review list and *Skipped* for entries you left unticked, writes *Collision* whenever a taken name forced a number, and fills in how many links pointed at a renamed file or folder.

### Changed

- The log folder and the number fields are checked when you leave the field: an invalid folder name (for example `a:b`, an empty or hidden segment) and values such as a quiet time of 0 are refused with a message instead of being saved or silently replaced.
- The review list keeps its scroll position and keyboard focus when you tick, untick or reject an entry, and the settings groups you opened stay open after a reset and when you reopen the settings.

### Fixed

- Switching *This device repairs* off on a desktop now sticks; before, Obsidian's local storage dropped the stored "off" and the switch came back on.
- A rename whose *Update links* dialog was confirmed only after the 10-second limit is now written to the log, and its target path is released again instead of staying reserved until restart.

## [0.1.0] — 2026-11-09

### Added

- Automatic repair of file names that Obsidian Sync or links reject, after a quiet time, folders before their contents, one rename at a time, links following through Obsidian's file manager.
- Collision rules: identical content leaves the file as a marked duplicate, different content gets a number, nothing is overwritten or deleted.
- Every extension is repaired automatically while *Automatically update internal links* is on; there is no list of known extensions. A name that becomes invalid only through a change of the rules is treated as existing: it goes to the review list instead of being renamed.
- Review list with *Automatic* and *Review first* modes, per-entry *Always keep*, and protection of names that existed before the first start on a device.
- Protection against writers that re-create the same invalid path (three repairs in ten minutes, then the review list and a notice).
- Log as one `.jsonl` file per device and month, with origin, effect, environment and chosen front matter fields, and a log view with filters.
- Plugin API v1 (`sanitizeName`, `checkName`) for writing plugins, with the fallback `safeFileName` in `obsidian-kit`.
- Settings tab with replacements per character, exceptions in `.gitignore` style, log options and advanced values; device values stay on the device.
- English and German texts, documentation in both languages, README with screenshots of the review list, the log and the settings.
