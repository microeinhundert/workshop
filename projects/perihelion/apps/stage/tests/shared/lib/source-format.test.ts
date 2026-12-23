import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { thrownText } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path, Predicate, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkSources, writeSources } from '#src/shared/lib/source-format.ts';
import { SourcesUnformatted, SourceUnformattable } from '#src/shared/model/stage-failures.ts';

/**
 * A header in the project's layout.
 */
const LAID_OUT_HEADER = '#pragma once\n\nnamespace Perihelion\n{\n\tint32 Beats();\n}\n';

/**
 * The same source with its layout lost.
 */
const CRAMPED_SOURCE = 'int32 Beats(){return 128;}\n';

/**
 * The source file the cases format, relative to the project.
 */
const BEATS = 'Source/Perihelion/Private/Beats.cpp';

/**
 * How the failure of a file clang-format cannot format begins, before clang-format's own text.
 */
const UNFORMATTABLE = `clang-format cannot format ${BEATS}: `;

/**
 * A temporary project with this workspace's `.clang-format` and the given files below `Source/`.
 */
const projectWith = Effect.fnUntraced(function* (sources: { readonly [File in string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const workspace = yield* packageRoot(import.meta.dirname);
  const style = yield* fileSystem.readFileString(path.join(workspace, '.clang-format'));

  return yield* temporaryDirectory({
    '.clang-format': style,
    ...sources,
  });
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Source format', (it) => {
  it.effect('passes the check where every C++ and C# file is laid out', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        'Source/Perihelion/Public/Beats.h': LAID_OUT_HEADER,
        'Source/Perihelion/Shaders.ush': CRAMPED_SOURCE,
      });

      yield* checkSources(root);
    });
  });

  it.effect('fails the check with SourcesUnformatted, listing each file clang-format would change', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        [BEATS]: CRAMPED_SOURCE,
        'Source/Perihelion/Public/Beats.h': LAID_OUT_HEADER,
      });

      const result = yield* Effect.result(checkSources(root));

      assertFailure(
        result,
        SourcesUnformatted.make({
          files: [BEATS],
          message: `clang-format would change ${BEATS}: run \`npm run fmt\`.`,
        }),
      );
    });
  });

  it.effect('lays out the files the check would fail on, printing each, after which the check passes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        [BEATS]: CRAMPED_SOURCE,
      });

      yield* writeSources(root);

      const text = yield* fileSystem.readFileString(path.join(root, BEATS));

      assert.strictEqual(text, 'int32 Beats()\n{\n\treturn 128;\n}\n');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`formatted ${BEATS}`]);

      yield* checkSources(root);
    });
  });

  it.effect('fails with SourceUnformattable, naming the file, where clang-format refuses the style', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.clang-format': 'BasedOnStyle: Nowhere\n',
        [BEATS]: CRAMPED_SOURCE,
      });

      const failure = yield* Effect.flip(checkSources(root));

      assertTrue(Predicate.isTagged(failure, 'SourceUnformattable'));
      assertTrue(Predicate.isError(failure.cause));

      const said = thrownText(failure.cause);

      deepStrictEqual(
        failure,
        SourceUnformattable.make({
          cause: failure.cause,
          file: BEATS,
          message: String.concat(UNFORMATTABLE, said),
        }),
      );

      // clang-format words what follows the colon; the test holds one piece of it.
      assert.include(said, 'Unknown value for BasedOnStyle: Nowhere');
    });
  });
});
