import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, FileSystem, Layer, Path, Record, Tuple } from 'effect';
import { TestConsole } from 'effect/testing';

import { keepingResponseFiles } from '#src/features/source-lint/api/build-files.ts';
import { BUILT, builtBefore, CUES_RESPONSE, datedBack, LASERS_RESPONSE, MAKEFILE, rewrittenByBuildTool, textsAndTimes } from '#tests/helpers/build-folder.ts';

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

/**
 * Three times as many response files as are moved at once.
 */
const MANY_RESPONSES = Array.makeBy(48, (index) => {
  return `Unit${index}.cpp.o.rsp`;
});

/**
 * Every fourth of the many response files, so that some have yet to be
 * moved when one of these is refused, in whatever order they are moved.
 */
const EVERY_FOURTH = Array.filter(MANY_RESPONSES, (_, index) => {
  return index % 4 === 0;
});

/**
 * A response file by its name, as a build writes it.
 */
const builtText = (file: string) => {
  return Tuple.make(file, '-include-pch "UnrealEd.gch"');
};

// A test console per case, so each reads only what its own run logged.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})("The build's response files", (it) => {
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

  it.effect('are all put back but those whose version before is gone, which is logged once and does not fail the work', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      yield* writeFiles(folder, Record.fromIterableWith(MANY_RESPONSES, builtText));
      yield* datedBack(folder, MANY_RESPONSES);

      const versionsGone = Effect.forEach(
        EVERY_FOURTH,
        (file) => {
          return fileSystem.remove(path.join(folder, `${file}.old`));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const answer = yield* rewrittenByBuildTool(folder, MANY_RESPONSES, FOR_DATABASE).pipe(Effect.andThen(versionsGone), Effect.as('read'), keepingResponseFiles(folder));

      const texts = yield* textsAndTimes(folder, MANY_RESPONSES);

      const changed = Array.filter(MANY_RESPONSES, (_, index) => {
        return texts[index]?.text === FOR_DATABASE;
      });

      const warnings = yield* TestConsole.logLines;

      assert.strictEqual(answer, 'read');
      assert.deepStrictEqual(changed, EVERY_FOURTH);
      assert.lengthOf(warnings, 1);
    });
  });

  it.effect('are left alone, with nothing logged, where there were none, as before the first build', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* writeFiles(folder, {
        'build/Cues.cpp.o.rsp': FOR_DATABASE,
      }).pipe(keepingResponseFiles(`${folder}/build`));

      const [cues] = yield* textsAndTimes(folder, ['build/Cues.cpp.o.rsp']);
      const warnings = yield* TestConsole.logLines;

      assert.strictEqual(cues?.text, FOR_DATABASE);
      assert.deepStrictEqual(warnings, []);
    });
  });
});
