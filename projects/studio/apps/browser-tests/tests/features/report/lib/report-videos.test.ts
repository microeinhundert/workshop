import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, HashMap, Layer, Option, Path, Record, Ref } from 'effect';

import { VideoUploads } from '#src/features/report/api/video-uploads.ts';
import { placeVideos, type VideoSources } from '#src/features/report/lib/report-videos.ts';
import type { CaseResult, Manifest } from '#src/features/results/model/manifest.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * URL of the run's artifact.
 */
const ARTIFACT_URL = 'https://github.com/o/r/actions/runs/1/artifacts/2';

/**
 * A passed case whose recording is `<id>.mp4`.
 */
const recorded = (id: string): CaseResult => {
  return {
    explanation: Option.none(),
    id,
    screenshot: Option.none(),
    seededState: `State of ${id}.`,
    steps: [
      {
        action: 'Open the library.',
        expected: 'It shows one image.',
      },
    ],
    userStory: `Story of ${id}`,
    usesOneOffBuilder: false,
    verdict: 'passed',
    video: Option.some(`${id}.mp4`),
  };
};

/**
 * A manifest of the given cases.
 */
const manifestOf = (...cases: readonly CaseResult[]): Manifest => {
  return {
    cases,
    kind: 'cases',
    notTested: [],
  };
};

/**
 * A results folder holding one recording per given case id, each of the given size in bytes.
 */
const makeFolder = Effect.fnUntraced(function* (recordings: { readonly [key: string]: number }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();

  yield* Effect.forEach(
    Record.toEntries(recordings),
    ([id, bytes]) => {
      const file = path.join(folder, `${id}.mp4`);

      return Effect.andThen(fileSystem.writeFileString(file, ''), fileSystem.truncate(file, bytes));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return folder;
});

/**
 * Uploads in memory: a recording whose file name is in `refused` fails to upload; any other is uploaded to a URL
 * named after it. Every attempted upload is recorded by file name.
 */
const uploadsLayer = (attempts: Ref.Ref<readonly string[]>, refused: readonly string[]) => {
  return Layer.effect(
    VideoUploads,
    Effect.gen(function* () {
      const path = yield* Path.Path;

      return VideoUploads.of({
        upload: (file) => {
          const name = path.basename(file);

          const outcome = Array.contains(refused, name)
            ? Effect.fail(
                ToolFailed.make({
                  message: `Could not upload ${name}.`,
                  output: 'HTTP 502',
                }),
              )
            : Effect.succeed(`https://github.com/user-attachments/assets/${name}`);

          return Effect.andThen(
            Ref.update(attempts, (earlier) => {
              return [...earlier, name];
            }),
            outcome,
          );
        },
      });
    }),
  );
};

/**
 * Runs a case with the in-memory uploads.
 */
const withUploads = (attempts: Ref.Ref<readonly string[]>, refused: readonly string[]) => {
  return Effect.provide(uploadsLayer(attempts, refused));
};

/**
 * Places the recordings of a manifest with the in-memory uploads and returns the placements with the uploads that
 * were attempted.
 */
const place = Effect.fnUntraced(function* (manifest: Manifest, sources: VideoSources, refused: readonly string[] = []) {
  const attempts = yield* Ref.make<readonly string[]>([]);
  const placements = yield* placeVideos(manifest, sources).pipe(withUploads(attempts, refused));

  return {
    attempts: yield* Ref.get(attempts),
    placements,
  };
});

/**
 * Ten megabytes (decimal), the largest recording a comment plays inline.
 */
const INLINE_LIMIT = 10_000_000;

layer(NodeServices.layer)('Report videos', (it) => {
  it.effect('uploads a recording within the size limit and plays it inline', () => {
    return Effect.gen(function* () {
      const folder = yield* makeFolder({
        small: INLINE_LIMIT,
      });

      const { attempts, placements } = yield* place(manifestOf(recorded('small')), {
        artifactUrl: Option.some(ARTIFACT_URL),
        folder,
        shouldUpload: true,
      });

      assert.deepStrictEqual(attempts, ['small.mp4']);
      assert.deepStrictEqual(
        HashMap.get(placements, 'small'),
        Option.some({
          kind: 'inline',
          url: 'https://github.com/user-attachments/assets/small.mp4',
        }),
      );
    });
  });

  it.effect('links an oversized recording to the artifact without uploading it, and still plays the others inline', () => {
    return Effect.gen(function* () {
      const folder = yield* makeFolder({
        big: INLINE_LIMIT + 1,
        small: 1000,
      });

      const { attempts, placements } = yield* place(manifestOf(recorded('big'), recorded('small')), {
        artifactUrl: Option.some(ARTIFACT_URL),
        folder,
        shouldUpload: true,
      });

      assert.deepStrictEqual(attempts, ['small.mp4']);
      assert.deepStrictEqual(
        HashMap.get(placements, 'big'),
        Option.some({
          kind: 'artifact',
          url: ARTIFACT_URL,
        }),
      );
      assert.deepStrictEqual(
        HashMap.get(placements, 'small'),
        Option.some({
          kind: 'inline',
          url: 'https://github.com/user-attachments/assets/small.mp4',
        }),
      );
    });
  });

  it.effect('uploads nothing for a local report', () => {
    return Effect.gen(function* () {
      const folder = yield* makeFolder({
        small: 1000,
      });

      const { attempts, placements } = yield* place(manifestOf(recorded('small')), {
        artifactUrl: Option.none(),
        folder,
        shouldUpload: false,
      });

      assert.deepStrictEqual(attempts, []);
      assert.isTrue(HashMap.isEmpty(placements));
    });
  });

  it.effect('links a recording whose upload failed to the artifact, and still plays the others inline', () => {
    return Effect.gen(function* () {
      const folder = yield* makeFolder({
        refused: 1000,
        small: 1000,
      });

      const { attempts, placements } = yield* place(
        manifestOf(recorded('refused'), recorded('small')),
        {
          artifactUrl: Option.some(ARTIFACT_URL),
          folder,
          shouldUpload: true,
        },
        ['refused.mp4'],
      );

      assert.deepStrictEqual(attempts, ['refused.mp4', 'small.mp4']);
      assert.deepStrictEqual(
        HashMap.get(placements, 'refused'),
        Option.some({
          kind: 'artifact',
          url: ARTIFACT_URL,
        }),
      );
      assert.deepStrictEqual(
        HashMap.get(placements, 'small'),
        Option.some({
          kind: 'inline',
          url: 'https://github.com/user-attachments/assets/small.mp4',
        }),
      );
    });
  });
});
