import { Array, Console, Effect, FileSystem, HashMap, Match, Option, Path, Tuple } from 'effect';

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
 * Uploads one recording. A failed upload costs only that recording its player, so it is reported on standard error
 * and the recording is left to the artifact; the rest of the report still goes out.
 */
const uploadOrLeave = Effect.fnUntraced(function* (file: string) {
  const uploads = yield* VideoUploads;

  return yield* uploads.upload(file).pipe(
    Effect.asSome,
    Effect.catchTag('ToolFailed', (failure) => {
      return Effect.as(Console.error(`${failure.message} It is linked to the artifact instead.\n${failure.output}`), Option.none<string>());
    }),
  );
});

/**
 * Places the recording of one case: uploads it when uploading is on and it is small enough to play inline, and
 * otherwise leaves it to the artifact. A case without a recording has no placement.
 */
const placeCaseVideo = Effect.fnUntraced(function* (result: CaseResult, { artifactUrl, folder, shouldUpload }: VideoSources) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (Option.isNone(result.video)) {
    return Option.none();
  }

  const file = path.join(folder, result.video.value);
  const info = yield* fileSystem.stat(file);
  const uploadedUrl = shouldUpload && isInlineSize(info.size) ? yield* uploadOrLeave(file) : Option.none<string>();

  const placement = placeVideo({
    artifactUrl,
    size: info.size,
    uploadedUrl,
  });

  return Option.map(placement, (placed) => {
    return Tuple.make(result.id, placed);
  });
});

/**
 * Places the recordings of the given cases, one after another, by case id.
 */
const placeCaseVideos = Effect.fnUntraced(function* (cases: readonly CaseResult[], sources: VideoSources) {
  const placed = yield* Effect.forEach(
    cases,
    (result) => {
      return placeCaseVideo(result, sources);
    },
    {
      concurrency: 1,
    },
  );

  return HashMap.fromIterable(Array.getSomes(placed));
});

/**
 * Places the recordings of a manifest's cases, by case id.
 */
export const placeVideos = Effect.fn('placeVideos')(
  function* (manifest: Manifest, sources: VideoSources) {
    return yield* Match.value(manifest).pipe(
      Match.discriminatorsExhaustive('kind')({
        cases: ({ cases }) => {
          return placeCaseVideos(cases, sources);
        },
        'nothing-to-test': () => {
          return Effect.succeed<VideoPlacements>(HashMap.empty());
        },
      }),
    );
  },
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(
      ToolFailed.make({
        message: `Could not read a recording of the results folder: ${cause.message}`,
        output: '',
      }),
    );
  }),
);
