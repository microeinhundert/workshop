import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { SourcesUnformatted } from '#src/features/source-format/model/format-failures.ts';
import { SourcesLinked } from '#src/features/sources/model/source-failures.ts';
import { CRAMPED, crampedStage, LAID_OUT, runFormat, textsOf } from '#tests/helpers/cramped-stage.ts';

layer(NodeServices.layer)('Format command on names that go through links', (it) => {
  it.effect.each([
    {
      target: '../../..',
      through: 'a folder above the repository',
      way: 'repository/apps/stage/Source/',
    },
    {
      target: '',
      through: "the stage's folder",
      way: 'Source/',
    },
    {
      target: 'Source',
      through: 'a folder of its sources',
      way: '',
    },
  ])('lays out a file whose name goes through a link to $through, and no other', ({ target, way }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* crampedStage();
      const elsewhere = yield* temporaryDirectory();
      const link = path.join(elsewhere, 'linked');

      yield* fileSystem.symlink(path.join(root, target), link);

      const name = path.join(link, way, 'Bars.h');
      const checked = yield* runFormat(root, ['--check', name]);
      const written = yield* runFormat(root, [name]);
      const texts = yield* textsOf(root, ['Shaders/Bars.ush', 'Source/Bars.h']);

      assertFailure(
        checked.value,
        SourcesUnformatted.make({
          files: ['Source/Bars.h'],
          message: "clang-format would change Source/Bars.h: run `npm run fmt:source -- Source/Bars.h` in the stage's folder.",
        }),
      );
      assertSuccess(written.value, undefined);
      assert.deepStrictEqual(written.logLines, ['formatted Source/Bars.h']);
      assert.deepStrictEqual(texts, [CRAMPED, LAID_OUT]);
    });
  });

  it.effect('refuses a link it is given out of Source/ as it does in the whole source, by whichever way it is named, and writes nothing through it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* crampedStage();
      const elsewhere = yield* temporaryDirectory();

      yield* writeFiles(elsewhere, {
        'Bars.h': CRAMPED,
      });
      yield* fileSystem.symlink(path.join(elsewhere, 'Bars.h'), path.join(root, 'Source/Linked.h'));
      yield* fileSystem.symlink(root, path.join(elsewhere, 'stage'));

      const whole = yield* runFormat(root, []);
      const named = yield* runFormat(root, ['Source/Linked.h']);
      const throughLink = yield* runFormat(root, [path.join(elsewhere, 'stage/Source/Linked.h')]);
      const texts = yield* textsOf(elsewhere, ['Bars.h']);

      const refusal = SourcesLinked.make({
        links: ['Source/Linked.h'],
        message: 'links, which are neither read nor written through: Source/Linked.h. Take them out of Source/ and Shaders/, and name a file where it stands.',
      });

      assertFailure(whole.value, refusal);
      assertFailure(named.value, refusal);
      assertFailure(throughLink.value, refusal);
      assert.deepStrictEqual(texts, [CRAMPED]);
    });
  });
});
