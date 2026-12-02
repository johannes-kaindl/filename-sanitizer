import { Plugin } from "obsidian";
import { mountFilenameSanitizer, type SanitizerController } from "./vendor/kit-app/filename-sanitizer";
import type { FilenameSanitizerApi } from "./vendor/kit/filename-sanitizer-source";

export default class FilenameSanitizerPlugin extends Plugin {
  controller!: SanitizerController;
  /** Öffentliche Plugin-API v1 (`app.plugins.plugins["filename-sanitizer"].api`). */
  api!: FilenameSanitizerApi;

  async onload(): Promise<void> {
    this.controller = await mountFilenameSanitizer(this);
    this.api = this.controller.api;
  }
}
