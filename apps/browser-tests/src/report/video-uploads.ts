import { Context, Effect, Layer, type Option } from 'effect';

import type { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Uploads one recording and returns its URL; none when it was not uploaded.
 */
interface VideoUploader {
  readonly upload: (file: string) => Effect.Effect<Option.Option<string>, ToolFailed>;
}

/**
 * Uploads a recording to GitHub so a pull request comment can play it inline, and returns its URL; none when the
 * recording was not uploaded.
 */
export class VideoUploads extends Context.Service<VideoUploads, VideoUploader>()('@studio/browser-tests/report/video-uploads/VideoUploads') {
  /**
   * No upload: every recording is left to the run's artifact. This is the only implementation until the upload
   * mechanism and its token are proven (issue #10).
   */
  static readonly layerUnavailable = Layer.succeed(
    VideoUploads,
    VideoUploads.of({
      upload: () => {
        return Effect.succeedNone;
      },
    }),
  );
}
