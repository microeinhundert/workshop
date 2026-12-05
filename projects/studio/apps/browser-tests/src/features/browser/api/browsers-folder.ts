import { Context, Effect, Layer } from 'effect';

import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';

/**
 * The browsers folder a command's specs run Playwright with, the one place that decides it: built once by
 * `requireFfmpegBuild` where a command provides {@link BrowsersFolder.layerNoDeps}, and read by `runSpec`.
 */
export class BrowsersFolder extends Context.Service<BrowsersFolder>()('@microeinhundert/studio-browser-tests/features/browser/api/browsers-folder/BrowsersFolder', {
  make: Effect.map(requireFfmpegBuild, (path) => {
    return {
      path,
    };
  }),
}) {
  /**
   * The folder `requireFfmpegBuild` synthesizes; building it fails, naming the fix, where no ffmpeg build can be found.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
