// vendored from obsidian-kit@0.136.0, src/apps/filename-sanitizer/styles.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Das eigene Stylesheet von Filename Sanitizer (Präfix `fsan-`): Ansicht und Einstellungs-Tab, nur Theme-Variablen, kein `!important` (UI-STANDARD §3). Die `styles.css` des Plugins trägt davor die CSS-Konstanten der genutzten Kit-Bausteine; `tests/apps/filename-sanitizer/styles.test.ts` hält die Regeln fest. */
export const FILENAME_SANITIZER_CSS = `/* Filename Sanitizer — Ansicht. Nur Theme-Variablen, keine Vorrang-Markierung (UI-STANDARD §3). */
.fsan-panel {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
  padding: var(--size-4-2);
}
.fsan-note {
  color: var(--text-muted);
  font-size: var(--font-ui-small);
}
.fsan-warning {
  color: var(--text-warning);
  font-size: var(--font-ui-small);
}
.fsan-apply {
  display: flex;
  align-items: center;
  gap: var(--size-4-2);
  flex-wrap: wrap;
}
.fsan-apply button {
  min-height: var(--input-height);
}
.fsan-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--size-4-2);
  align-items: flex-end;
}
.fsan-filter {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-1);
  font-size: var(--font-ui-small);
  color: var(--text-muted);
}
.fsan-empty {
  color: var(--text-muted);
  padding: var(--size-4-4) 0;
}
.fsan-log-row {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-1);
  padding: var(--size-4-2) 0;
  border-bottom: 1px solid var(--background-modifier-border);
  font-size: var(--font-ui-small);
}
.fsan-log-head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--size-4-2);
  color: var(--text-muted);
}
.fsan-log-event {
  color: var(--text-normal);
  font-weight: var(--font-semibold);
}
.fsan-log-paths {
  overflow-wrap: anywhere;
}
.fsan-log-message {
  color: var(--text-muted);
  overflow-wrap: anywhere;
}
`;
