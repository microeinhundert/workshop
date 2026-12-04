import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { attempt, readCapturedPages, writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import { CapturedVisitSchema } from '#src/features/capture/model/captured-page.ts';

/**
 * A page that loaded a build.
 */
const LOAD = CapturedVisitSchema.make({
  build: Option.some('AbCd1234'),
  name: 'library/home',
});

/**
 * A state reached by an interaction, which loaded no build.
 */
const INTERACTION = CapturedVisitSchema.make({
  build: Option.none(),
  name: 'library/viewer',
});

describe('Capture files', () => {
  layer(NodeServices.layer)('measurement files', (nodeIt) => {
    nodeIt.effect('reads back in the order of their names what was written', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, INTERACTION);
        yield* writeCapturedPage(output, LOAD);

        const pages = yield* readCapturedPages(output);

        assert.deepStrictEqual(pages, [LOAD, INTERACTION]);
      });
    });

    nodeIt.effect('names a file after the page with `--` for the slash of its name', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, LOAD);

        const files = yield* fileSystem.readDirectory(path.join(output, 'measurements'));

        assert.deepStrictEqual(files, ['library--home.json']);
      });
    });
  });

  it.effect('names the step of a rejected promise in a tool failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        attempt('load /x', () => {
          return Promise.reject(new Error('boom'));
        }),
      );

      assert.include(failure.message, 'load /x');
      assert.include(failure.message, 'boom');
    });
  });
});
