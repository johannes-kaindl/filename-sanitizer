---
plugin: filename-sanitizer
bereich: how-to
summary: "What to check when a file with an invalid name was not renamed or the plugin behaves unexpectedly."
---

# Troubleshooting

## A file with an invalid name was not renamed

Run **Open file names**. The reason is shown on its card:

- *Existing name*: it was there before the plugin's first start on this device, or it became invalid only when you changed the rules (replacements, extra characters). The plugin repairs only files that are new or renamed, so tick it and press **Rename N ticked** (N is the number of ticked names).
- *Waiting for your OK*: the mode is *Review first*; tick the name and press **Rename N ticked**. Or the switch *This device repairs* is off, as it is on phones and tablets by default; then the button is disabled. To rename on this device, turn the switch on, then run **Check file names now**.
- *Link update is off*: Obsidian's setting *Files and links → Automatically update internal links* is off. Turn it on, then run **Check file names now**; until then the button stays disabled as long as such a name is ticked. The plugin never changes that setting. With it off Obsidian asks a question for every renamed file that has backlinks and holds back the next rename until you answer; measured with Obsidian 1.15.1.
- *Keeps coming back*: the same path was repaired three times within ten minutes; the writer creates it again after each repair. Fix the writer (the log shows `caller` for API calls and the origin of the file); the plugin stops so no endless numbered copies appear.
- *Duplicate*: a file with the corrected name and identical content already exists. The plugin does not delete it; remove the extra copy yourself.
- *Paused*: a rename did not finish within 10 seconds, probably because a dialog was open. The automatic run stays paused until you restart Obsidian.

In the mode *Automatic*, **Check file names now** renames at once what the plugin may rename on its own. Names marked *Existing name* stay in the list for you to decide.

If the file is not listed: the quiet time may not be over yet, the path may match an exception, or the name contains a backslash (below). If the command **Open file names** is missing, the plugin has not started (next section).

## The plugin has not started

A notice says “Filename Sanitizer has not started, because its settings file cannot be read (…).” The settings file `data.json` in the plugin folder is damaged, only half synced or locked by another program. Until it can be read, the plugin renames nothing, and its usual commands, its view, its settings and its API are missing. As soon as it can be read, the plugin starts by itself.

- To keep your settings, wait until Obsidian Sync or the other program is done. If that does not help, restore the file from a backup or from the version history of Obsidian Sync.
- To begin again, press **Start over with default settings** in the notice. The damaged file stays in the plugin folder under another name (`data-unreadable-….json`), and your synced devices get the new settings too. The mode is then *Automatic* and there are no exceptions, so the plugin can at once rename files that an exception protected before. The log is kept for 12 months again, so older log files in the default log folder are deleted for good, even if you had chosen to keep everything.
- If you closed the notice, the command **Filename Sanitizer: Check settings file** shows it again.

If the notice says “Filename Sanitizer did not start completely.”, turn the plugin off and on again under *Settings → Community plugins*.

## A changed setting was not saved

- “Filename Sanitizer: The settings could not be saved (…). Your latest change is lost when Obsidian closes.” The disk may be full or `data.json` write-protected. Fix that before you close Obsidian, then change any setting, for example turn a switch off and on again. Every save writes all settings, so your latest change is saved with it.
- “Filename Sanitizer: The settings file has been locked for a minute (…), so it is unclear whether your latest change was saved.” Another program, such as a virus scanner or a sync tool, may be using the file. Wait until it is done, then change any setting in the same way.
- “Filename Sanitizer: Settings have arrived from another device and replaced your latest change on this device. Please make it again.” Two devices changed the settings at about the same time.

## A renamed note did not get its old name as an alias

The entry in the tab *Log* names the reason, for example:

- `alias not set: “…” is not saved as UTF-8; nothing was written, because its special characters would be lost. Save the file as UTF-8 in another editor.` The note uses another encoding, for example Latin-1. After saving it as UTF-8 you can add the alias yourself.
- `alias not set: The properties of “…” cannot be read: …` The front matter at the top of the note is not valid. Correct it, then add the alias yourself.

If the entry gives no reason, the setting *Keep the old name as an alias* is off, the file is not a Markdown note, or the note already had that alias.

## Names with a backslash

Obsidian does not index a file whose name contains `\` and sends no event for it (measured on macOS). The plugin cannot see it. Rename it in your file manager.

## A race between two computers

When two desktops with the plugin on repair the same file, the one where the file appeared usually wins and the other finds nothing to do. If both rename at once, the second finds the target with identical content and leaves the file as a duplicate in the review list instead of making a numbered copy (files over 50 MB are not compared and get a number). Whether Sync still creates a copy in a real race is not measured yet; keep *This device repairs* on for one desktop if you see copies.

## Not measured yet

- Which characters Obsidian Sync on iPhone, iPad and Android refuses beyond the default table (emoji, trailing dot, very long names).
- Whether Obsidian Sync carries the `.jsonl` log files by default.
- Whether five seconds of quiet are enough for a long Claude Code session (Write followed by Edit); change *Quiet time (ms)* under *Advanced* (it applies after a restart) if the plugin renames a file while it is still being written.
