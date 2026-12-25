# Security Policy

## Supported Versions

Security updates are provided for the most recently released version of Filename Sanitizer. Older versions do not receive backported fixes; please update to the latest release.

| Version | Supported |
| ------- | --------- |
| Latest release | :white_check_mark: |

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public issues. Report them privately by email to **code@jkaindl.de** (PGP-encrypted mail is welcome). You will receive a prompt acknowledgement and updates as the fix progresses.

## Data Handling / Scope

Filename Sanitizer is a fully local plugin:

- **No network access.** The plugin makes no outbound requests.
- **No telemetry, no analytics, no remote logging.**
- **Reads file names and folder names** of the vault through the Obsidian API. It reads file contents only to compare two files whose names collide and to add the alias to a renamed note, and front matter fields (and, if you turn the option on, the first characters of the text) only when it writes a log line.
- **Writes** its settings (`data.json`), a log folder inside the vault (one `.jsonl` file per device and month) and, after a successful rename, an alias in the renamed note. Values that belong to one device (its name, the switch *This device repairs*, the list of names that were already invalid) are kept in Obsidian's local storage. The device name also appears in the name of the log file and in every log line. If `data.json` is damaged and you choose to start over, the damaged file stays in the plugin folder as `data-unreadable-<checksum>.json`. The plugin renames files and folders with `fileManager.renameFile` so links follow.
- **Never overwrites or deletes a file of yours.** It removes only files of its own, for good and not through the trash: log files older than the retention time (12 months by default, 0 keeps everything) and a second, identical copy of a damaged settings file.

If you have questions about the plugin's data handling beyond what is described here, the same private contact applies.
