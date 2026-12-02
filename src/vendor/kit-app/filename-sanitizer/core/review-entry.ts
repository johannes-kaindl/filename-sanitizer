// vendored from obsidian-kit@0.117.0, src/apps/filename-sanitizer/core/review-entry.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { ReviewReason } from "./decide";
import type { FilenameHit } from "../../../kit/filename-policy";

export interface ReviewEntry {
  path: string;
  isFolder: boolean;
  target: string;
  /** `stalled`: die Automatik hält an, weil eine Umbenennung die Frist überschritt. */
  reason: ReviewReason | "identical" | "stalled";
  hits: FilenameHit[];
}
