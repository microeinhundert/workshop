import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { ReferenceFilesUnusable } from '#src/features/reference/model/reference-failures.ts';
import { referenceStageRoot } from '#tests/helpers/reference-fixtures.ts';
import { runReference } from '#tests/helpers/reference-runs.ts';

/**
 * A capture of one small frame.
 */
const ONE_FRAME = ['capture', '--view', 'solo', '--time', '1', '--resolution', '16x9'];

/**
 * A benchmark of one view at a small size.
 */
const ONE_BENCH = ['bench', '--view', 'solo', '--resolution', '16x9'];

/**
 * How the failure of a manifest that is none begins, before the decoder's own text.
 */
const manifestUnusable = (project: string) => {
  return `The manifest of the reference frames ${project}/Saved/Reference/manifest.json could not be brought up to date: `;
};

/**
 * Runs the `reference` command line in a stand-in project with the given files written over it, and gives the project
 * and the failure.
 */
const failingWith = Effect.fnUntraced(function* (args: readonly string[], files: { readonly [File in string]: string }) {
  const root = yield* referenceStageRoot();

  yield* writeFiles(root, files);

  const { project, result } = yield* runReference(args, {
    root,
  });

  return {
    failure: yield* Effect.flip(Effect.fromResult(result)),
    project,
  };
});

layer(NodeServices.layer)('Reference command, where its files cannot be used', (it) => {
  it.effect('capture fails with ReferenceFilesUnusable, naming the file, where the page is not there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* referenceStageRoot();

      yield* fileSystem.remove(path.join(root, 'reference/Perihelion.html'));

      const { project, record, result } = yield* runReference(ONE_FRAME, {
        root,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ReferenceFilesUnusable.make({
          message: `The reference page could not be copied with its hook: NotFound: FileSystem.readFile (${project}/reference/Perihelion.html)`,
        }),
      );
      assert.deepStrictEqual(record.sessions, []);
    });
  });

  it.effect('capture fails with ReferenceFilesUnusable, naming the folder, where the frames’ folder cannot be made', () => {
    return Effect.gen(function* () {
      const { failure, project } = yield* failingWith(ONE_FRAME, {
        'Saved/Reference/frames': 'a file where the folder goes',
      });

      deepStrictEqual(
        failure,
        ReferenceFilesUnusable.make({
          message: `The reference frames could not be written: AlreadyExists: FileSystem.makeDirectory (${project}/Saved/Reference/frames)`,
        }),
      );
    });
  });

  it.effect('capture fails with ReferenceFilesUnusable, naming the frame, where one cannot be written', () => {
    return Effect.gen(function* () {
      const { failure, project } = yield* failingWith(ONE_FRAME, {
        'Saved/Reference/frames/solo_1s.png/a folder where the file goes': '',
      });

      deepStrictEqual(
        failure,
        ReferenceFilesUnusable.make({
          message: `The reference frames could not be written: BadResource: FileSystem.writeFile (${project}/Saved/Reference/frames/solo_1s.png)`,
        }),
      );
    });
  });

  it.effect('capture fails with ReferenceFilesUnusable, naming the manifest, where the one an earlier capture left is none', () => {
    return Effect.gen(function* () {
      const { failure, project } = yield* failingWith(ONE_FRAME, {
        'Saved/Reference/manifest.json': '{"frames": "none"}',
      });

      const said = pipe(failure.message, String.slice(manifestUnusable(project).length));

      deepStrictEqual(
        failure,
        ReferenceFilesUnusable.make({
          message: String.concat(manifestUnusable(project), said),
        }),
      );

      // The decoder words what follows the colon; the test holds one piece of it.
      assert.include(said, 'frames');
    });
  });

  it.effect('bench fails with ReferenceFilesUnusable, naming the report, where it cannot be written', () => {
    return Effect.gen(function* () {
      const { failure, project } = yield* failingWith(ONE_BENCH, {
        'Saved/Reference/bench-16x9.json/a folder where the file goes': '',
      });

      deepStrictEqual(
        failure,
        ReferenceFilesUnusable.make({
          message: `The report of the benchmark could not be written: BadResource: FileSystem.writeFile (${project}/Saved/Reference/bench-16x9.json)`,
        }),
      );
    });
  });
});
