// vendored from obsidian-kit@0.136.0, src/apps/filename-sanitizer/core/plan.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Der Plan einer Reparatur für einen Bereich: was ohne Rückfrage umbenannt würde und was in die Prüfliste gehört. Den Plan rechnet der Motor
 *  (`RepairEngine.plan`), Probelauf und echter Lauf lesen dieselbe Form. Ohne `obsidian`. */
import type { ReviewEntry } from "./review-entry";

export interface PlanCase {
  /** Pfad beim Planen. */
  path: string;
  isFolder: boolean;
  /** Bei `rename`: der Pfad nach dem Lauf, auch hinter Ordnern, die derselbe Lauf umbenennt. Bei `review`: der vorgeschlagene Zielpfad. */
  to: string;
  /** `rename`: was die Oberfläche ohne Rückfrage umbenennt. `review`: alles andere, mit Grund. */
  action: "rename" | "review";
  reason?: ReviewEntry["reason"];
  rules: string[];
  /** Bei `rename`: Notizen, die beim Planen auf den Pfad (bei einem Ordner: auf alles darunter) zeigten; sonst leer. */
  linkedFrom: string[];
}

export interface RepairPlan {
  /** In Reparaturreihenfolge: Ordner vor ihrem Inhalt. */
  cases: PlanCase[];
  /** So viele Namen im Bereich brechen die Regeln, stehen aber in den Ausnahmen. */
  excepted: number;
  /** Ordner mit falschem Namen oberhalb eines Falls, die außerhalb des Bereichs liegen: die Automatik der Oberfläche nähme sie mit, ein Lauf mit Bereich nicht. */
  outside: string[];
  /** Die Protokolldatei, in die ein Lauf jetzt schriebe. */
  logFile: string;
}

export interface RepairReport {
  renamed: { from: string; to: string }[];
  /** Nicht umbenannt, weil die Oberfläche erst fragt; `path` ist der Pfad nach dem Lauf. */
  held: PlanCase[];
  failed: { path: string; to: string; message: string }[];
  excepted: number;
  outside: string[];
  /** Eine Umbenennung hat die Frist überschritten: ob sie noch geschieht, ist offen, und die Automatik steht bis zum Neustart. */
  timedOut: boolean;
  /** Neue Pfade von Umbenennungen, die einen Fehler meldeten und trotzdem verschoben haben. */
  uncertain: string[];
  /** Die Protokolldateien, in denen Zeilen dieses Laufs stehen. */
  logFiles: string[];
  /** Mindestens eine Zeile ließ sich nicht schreiben. */
  logFailed: boolean;
  /** Notizen, die auf etwas zeigten, das umbenannt wurde. */
  linkedFrom: string[];
}

/** Die Ordner oberhalb von `path`, der oberste zuerst. */
export function ancestorsOf(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** `path`, wie er nach den Ordner-Umbenennungen in `moves` (alter Pfad → neuer Pfad) heißt; der tiefste umbenannte Ordner darüber zählt. */
export function movedPath(path: string, moves: ReadonlyMap<string, string>): string {
  for (const folder of ancestorsOf(path).reverse()) {
    const to = moves.get(folder);
    if (to !== undefined) return `${to}${path.slice(folder.length)}`;
  }
  return path;
}
