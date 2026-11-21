import { Array, Effect, FileSystem, HashMap, Option, Path } from 'effect';

import type { VideoPlacements } from '#src/report/report-comment.ts';
import { isInlineSize, placeVideo } from '#src/report/video-placement.ts';
import { VideoUploads } from '#src/report/video-uploads.ts';
import type { CaseResult, Manifest } from '#src/results/manifest.ts';
import { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Where the recordings of a report come from and may go: the results folder, the URL of the run's artifact when
 * there is one, and whether recordings are uploaded at all (a local report uploads nothing).
 */
export interface VideoSources {
  readonly artifactUrl: Option.Option<string>;
  readonly folder: string;
  readonly shouldUpload: boolean;
}

/**
 * Places the recording of one case: uploads it when uploading is on and it is small enough to play inline, and
 * otherwise leaves it to the artifact. A case without a recording has no placement.
 */
const placeCaseVideo = Effect.fnUntraced(function* (result: CaseResult, { artifactUrl, folder, shouldUpload }: VideoSources) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const uploads = yield* VideoUploads;

  if (Option.isNone(result.video)) {
    return Option.none();
  }

  const file = path.join(folder, result.video.value);
  const info = yield* fileSystem.stat(file);
  const uploadedUrl = shouldUpload && isInlineSize(info.size) ? yield* uploads.upload(file) : Option.none<string>();
  const placement = placeVideo({ artifactUrl, size: info.size, uploadedUrl });

  return Option.map(placement, (placed) => {
    return [result.id, placed] as const;
  });
});

/**
 * Places the recordings of a manifest's cases, by case id.
 */
export const placeVideos = Effect.fn('placeVideos')(
  function* (manifest: Manifest, sources: VideoSources) {
    if (manifest.kind === 'nothing-to-test') {
      const none: VideoPlacements = HashMap.empty();

      return none;
    }

    const placed = yield* Effect.forEach(
      manifest.cases,
      (result) => {
        return placeCaseVideo(result, sources);
      },
      { concurrency: 1 },
    );

    return HashMap.fromIterable(Array.getSomes(placed));
  },
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(ToolFailed.make({ message: `Could not read a recording of the results folder: ${cause.message}`, output: '' }));
  }),
);
