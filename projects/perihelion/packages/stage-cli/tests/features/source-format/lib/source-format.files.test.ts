import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { hermeticGit } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkSources, writeSources } from '#src/features/source-format/lib/source-format.ts';
import { SourceUndecodable } from '#src/features/source-format/model/format-failures.ts';
import { SourcesLinked, SourcesMissing } from '#src/features/sources/model/source-failures.ts';
import { projectOf, projectWith } from '#tests/helpers/laid-out-project.ts';

/**
 * A shader with its layout lost.
 */
const CRAMPED = 'static const float  Bars=8.0;\n';

/**
 * {@link CRAMPED} as the project lays it out.
 */
const LAID_OUT = 'static const float Bars = 8.0;\n';

/**
 * Bytes that are no UTF-8: {@link CRAMPED} with a letter of an older encoding in a comment at its end.
 */
const NOT_UTF_8 = Uint8Array.from([...new TextEncoder().encode(`${CRAMPED}// `), 0xe9, 0x0a]);

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Source format on the files it reads and writes', (it) => {
  it.effect('keeps the byte order mark of a file it lays out', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        'Shaders/Bar.ush': `\uFEFF${CRAMPED}`,
      });

      yield* writeSources(root);

      const bytes = yield* fileSystem.readFile(path.join(root, 'Shaders/Bar.ush'));

      assert.deepStrictEqual(bytes, new TextEncoder().encode(`\uFEFF${LAID_OUT}`));
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourceUndecodable, and writes nothing, where the bytes of a file it would lay out are no UTF-8', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        'Shaders/Bar.ush': CRAMPED,
        'Shaders/Beat.ush': '',
      });

      yield* fileSystem.writeFile(path.join(root, 'Shaders/Beat.ush'), NOT_UTF_8);

      const checked = yield* Effect.result(checkSources(root));
      const written = yield* Effect.result(writeSources(root));
      const other = yield* fileSystem.readFileString(path.join(root, 'Shaders/Bar.ush'));
      const bytes = yield* fileSystem.readFile(path.join(root, 'Shaders/Beat.ush'));

      const refusal = SourceUndecodable.make({
        file: 'Shaders/Beat.ush',
        message: 'Shaders/Beat.ush is not UTF-8, so laying it out would change its other bytes, and no file is written: save it as UTF-8.',
      });

      assertFailure(checked, refusal);
      assertFailure(written, refusal);
      assert.strictEqual(other, CRAMPED);
      assert.deepStrictEqual(bytes, NOT_UTF_8);
    }).pipe(hermeticGit);
  });

  it.effect('leaves out what the reflection tool writes and what git ignores', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const left = ['Shaders/Local.ush', 'Source/Bars.gen.cpp', 'Source/Bars.generated.h'];

      const root = yield* projectWith({
        '.gitignore': 'Local.ush\n',
        'Shaders/Local.ush': CRAMPED,
        'Source/Bars.gen.cpp': CRAMPED,
        'Source/Bars.generated.h': CRAMPED,
      });

      yield* checkSources(root);
      yield* writeSources(root);

      const printed = yield* TestConsole.logLines;

      const texts = yield* Effect.forEach(
        left,
        (file) => {
          return fileSystem.readFileString(path.join(root, file));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(printed, []);
      assert.deepStrictEqual(texts, Array.makeBy(left.length, Function.constant(CRAMPED)));
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourcesLinked on a link out of the source folders, and writes nothing through it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* projectWith({});
      const elsewhere = path.join(root, '../elsewhere');

      yield* writeFiles(elsewhere, {
        'Bar.ush': CRAMPED,
      });
      yield* fileSystem.symlink(path.join(elsewhere, 'Bar.ush'), path.join(root, 'Shaders/Bar.ush'));

      const result = yield* Effect.result(writeSources(root));
      const text = yield* fileSystem.readFileString(path.join(elsewhere, 'Bar.ush'));

      assertFailure(
        result,
        SourcesLinked.make({
          links: ['Shaders/Bar.ush'],
          message: 'links, which are neither read nor written through: Shaders/Bar.ush. Take them out of Source/ and Shaders/, and name a file where it stands.',
        }),
      );
      assert.strictEqual(text, CRAMPED);
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourcesMissing where a folder of the sources is not there', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        '.clang-format': 'BasedOnStyle: LLVM\n',
        'Source/Bars.h': '#pragma once\n',
      });

      const result = yield* Effect.result(checkSources(root));

      assertFailure(
        result,
        SourcesMissing.make({
          message: 'no folder Shaders/ in the stage, which keeps its sources in Shaders/ and Source/: run it in a whole checkout.',
          names: ['Shaders'],
        }),
      );
    }).pipe(hermeticGit);
  });
});
