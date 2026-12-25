import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Exit, FileSystem, Path } from 'effect';

import { keepingResponseFiles } from '#src/shared/api/build-files.ts';
import { BUILT, builtBefore, CUES_RESPONSE, LASERS_RESPONSE, MAKEFILE, rewrittenByBuildTool, textsAndTimes } from '#tests/helpers/build-folder.ts';

/**
 * What the build tool writes into a response file as it writes the compile database.
 */
const FOR_DATABASE = '-include "Definitions.h"';

/**
 * Both response files as the build left them.
 */
const AS_BUILT = [
  {
    text: BUILT[CUES_RESPONSE],
    writtenAt: 1_000_000,
  },
  {
    text: BUILT[LASERS_RESPONSE],
    writtenAt: 1_000_000,
  },
];

layer(NodeServices.layer)("The build's response files", (it) => {
  it.effect('are those of the run while the work goes on, and those of the build, text and time, once it has ended, whether it passed or failed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      yield* builtBefore(folder);

      const read = yield* rewrittenByBuildTool(folder, [CUES_RESPONSE], FOR_DATABASE).pipe(Effect.andThen(fileSystem.readFileString(path.join(folder, CUES_RESPONSE))), keepingResponseFiles(folder));

      const passed = yield* textsAndTimes(folder, [CUES_RESPONSE, LASERS_RESPONSE]);
      const failure = yield* rewrittenByBuildTool(folder, [CUES_RESPONSE, LASERS_RESPONSE], FOR_DATABASE).pipe(Effect.andThen(Effect.fail('stopped')), keepingResponseFiles(folder), Effect.exit);
      const failed = yield* textsAndTimes(folder, [CUES_RESPONSE, LASERS_RESPONSE]);

      assert.strictEqual(read, FOR_DATABASE);
      assert.deepStrictEqual(passed, AS_BUILT);
      assert.deepStrictEqual(failure, Exit.fail('stopped'));
      assert.deepStrictEqual(failed, AS_BUILT);
    });
  });

  it.effect('stay as the run left them where a build of the checkout ran meanwhile, whose files they may be', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* builtBefore(folder);
      yield* rewrittenByBuildTool(folder, [LASERS_RESPONSE, MAKEFILE], 'of another build').pipe(keepingResponseFiles(folder));

      const [cues, lasers] = yield* textsAndTimes(folder, [CUES_RESPONSE, LASERS_RESPONSE]);

      assert.deepStrictEqual(cues, AS_BUILT[0]);
      assert.strictEqual(lasers?.text, 'of another build');
    });
  });

  it.effect('do not fail the work where they cannot be put back, as where the version before is gone', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* builtBefore(folder);

      const answer = yield* writeFiles(folder, {
        [CUES_RESPONSE]: FOR_DATABASE,
      }).pipe(Effect.as('read'), keepingResponseFiles(folder));

      const [cues] = yield* textsAndTimes(folder, [CUES_RESPONSE]);

      assert.strictEqual(answer, 'read');
      assert.strictEqual(cues?.text, FOR_DATABASE);
    });
  });

  it.effect('are left alone where there were none, as before the first build', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* writeFiles(folder, {
        'build/Cues.cpp.o.rsp': FOR_DATABASE,
      }).pipe(keepingResponseFiles(`${folder}/build`));

      const [cues] = yield* textsAndTimes(folder, ['build/Cues.cpp.o.rsp']);

      assert.strictEqual(cues?.text, FOR_DATABASE);
    });
  });
});
