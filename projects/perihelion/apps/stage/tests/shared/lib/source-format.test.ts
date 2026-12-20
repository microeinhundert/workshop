import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';
import { CliError } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { checkSources, writeSources } from '#src/shared/lib/source-format.ts';
import { SourcesUnformatted } from '#src/shared/model/stage-failures.ts';

/**
 * A header in the project's layout.
 */
const LAID_OUT_HEADER = '#pragma once\n\nnamespace Perihelion\n{\n\tint32 Beats();\n}\n';

/**
 * The same source with its layout lost.
 */
const CRAMPED_SOURCE = 'int32 Beats(){return 128;}\n';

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
        'Source/Perihelion/Private/Beats.cpp': CRAMPED_SOURCE,
        'Source/Perihelion/Public/Beats.h': LAID_OUT_HEADER,
      });

      const result = yield* Effect.result(checkSources(root));

      assertFailure(
        result,
        SourcesUnformatted.make({
          files: ['Source/Perihelion/Private/Beats.cpp'],
          message: 'clang-format would change Source/Perihelion/Private/Beats.cpp: run `npm run fmt`.',
        }),
      );
    });
  });

  it.effect('lays out the files the check would fail on, printing each, after which the check passes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        'Source/Perihelion/Private/Beats.cpp': CRAMPED_SOURCE,
      });

      yield* writeSources(root);

      const text = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Private/Beats.cpp'));

      assert.strictEqual(text, 'int32 Beats()\n{\n\treturn 128;\n}\n');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['formatted Source/Perihelion/Private/Beats.cpp']);

      yield* checkSources(root);
    });
  });

  it.effect('fails with SourceUnformattable, naming the file, where clang-format refuses the style', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.clang-format': 'BasedOnStyle: Nowhere\n',
        'Source/Perihelion/Private/Beats.cpp': CRAMPED_SOURCE,
      });

      const failure = yield* Effect.flip(checkSources(root));

      assert.strictEqual(failure._tag, 'SourceUnformattable');
      assert.include(failure[CliError.userMessage], 'clang-format cannot format Source/Perihelion/Private/Beats.cpp');
      assert.include(failure[CliError.userMessage], 'Unknown value for BasedOnStyle: Nowhere');
    });
  });
});
