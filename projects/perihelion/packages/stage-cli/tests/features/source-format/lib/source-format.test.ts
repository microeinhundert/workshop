import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { thrownText } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { Effect, FileSystem, Path, Predicate, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkSources, writeSources } from '#src/features/source-format/lib/source-format.ts';
import { SourcesUnformatted, SourceUnformattable } from '#src/features/source-format/model/format-failures.ts';
import { projectOf, projectWith } from '#tests/helpers/laid-out-project.ts';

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

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Source format', (it) => {
  it.effect('passes the check where every shader, C++ and C# file is laid out, whatever a file in another language holds', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        'Shaders/Beats.ush': 'float Beats()\n{\n\treturn 128.0;\n}\n',
        'Source/Perihelion/Notes.txt': CRAMPED_SOURCE,
        'Source/Perihelion/Public/Beats.h': LAID_OUT_HEADER,
      });

      yield* checkSources(root);
    }).pipe(hermeticGit);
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
    }).pipe(hermeticGit);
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
    }).pipe(hermeticGit);
  });

  it.effect('moves every line of a block comment with the declaration below it, into a namespace and out of one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        [BEATS]: 'namespace\n{\n/**\n * The beats of a bar,\n * counted.\n */\nint32 Beats();\n}\n',
        'Source/Perihelion/Public/Beats.h': '\t/**\n\t * The beats of a bar,\n\t * counted.\n\t */\n\tint32 Beats();\n',
      });

      yield* writeSources(root);

      const nested = yield* fileSystem.readFileString(path.join(root, BEATS));
      const outer = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Public/Beats.h'));

      assert.strictEqual(nested, 'namespace\n{\n\t/**\n\t * The beats of a bar,\n\t * counted.\n\t */\n\tint32 Beats();\n}\n');
      assert.strictEqual(outer, '/**\n * The beats of a bar,\n * counted.\n */\nint32 Beats();\n');
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourceUnformattable, naming the file, where clang-format refuses the style', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        '.clang-format': 'BasedOnStyle: Nowhere\n',
        [BEATS]: CRAMPED_SOURCE,
        'Shaders/Notes.txt': 'No shader yet.\n',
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
    }).pipe(hermeticGit);
  });
});
