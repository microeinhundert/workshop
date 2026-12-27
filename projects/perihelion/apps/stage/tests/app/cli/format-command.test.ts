import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { hermeticGit } from '@microeinhundert/git/testing';
import { type FileTree, printedBy, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path } from 'effect';

import { SourcePlaceholderHeld, SourcesUnformatted, SourceTokensChanged, SourceUndecodable } from '#src/shared/model/format-failures.ts';
import { SourcesLinked } from '#src/shared/model/source-failures.ts';
import { stageRepository } from '#tests/helpers/careless-stage.ts';
import { stageStyle } from '#tests/helpers/laid-out-project.ts';
import { inStage } from '#tests/helpers/stage-fixtures.ts';
import { stage } from '#tests/helpers/stage-runs.ts';

/**
 * A line of C++, and of HLSL, with its layout lost.
 */
const CRAMPED = 'static const float  Bars=8.0;\n';

/**
 * {@link CRAMPED} as the project lays it out.
 */
const LAID_OUT = 'static const float Bars = 8.0;\n';

/**
 * A stage in a repository, in this workspace's style, with a header and a shader whose layout is lost, a header that is
 * laid out, and the given files.
 */
const crampedStage = Effect.fnUntraced(function* (files: FileTree = {}) {
  return yield* stageRepository({
    '.clang-format': yield* stageStyle,
    'Shaders/Bars.ush': CRAMPED,
    'Source/Bars.h': CRAMPED,
    'Source/Beats.h': LAID_OUT,
    ...files,
  });
});

/**
 * Runs `format` with the given arguments in a stage: how it ended, and the lines it printed.
 */
const runFormat = (root: string, args: readonly string[]) => {
  return printedBy(stage(['format', ...args]).pipe(inStage(root), hermeticGit, Effect.result));
};

/**
 * What files of a stage hold.
 */
const textsOf = Effect.fnUntraced(function* (root: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(path.join(root, file));
    },
    {
      concurrency: 1,
    },
  );
});

layer(NodeServices.layer)('Format command', (it) => {
  it.effect('lays out the whole source where it is given no file, and with --check fails on every file it would change', () => {
    return Effect.gen(function* () {
      const root = yield* crampedStage();
      const checked = yield* runFormat(root, ['--check']);
      const written = yield* runFormat(root, []);
      const texts = yield* textsOf(root, ['Shaders/Bars.ush', 'Source/Bars.h', 'Source/Beats.h']);

      assertFailure(
        checked.value,
        SourcesUnformatted.make({
          files: ['Shaders/Bars.ush', 'Source/Bars.h'],
          message: 'clang-format would change Shaders/Bars.ush, Source/Bars.h: run `npm run fmt`.',
        }),
      );
      assertSuccess(written.value, undefined);
      assert.deepStrictEqual(written.logLines, ['formatted Shaders/Bars.ush', 'formatted Source/Bars.h']);
      assert.deepStrictEqual(texts, [LAID_OUT, LAID_OUT, LAID_OUT]);
    });
  });

  it.effect.each([
    {
      from: "the stage's folder",
      nameOf: Function.constant('Source/Bars.h'),
    },
    {
      from: "the repository's folder",
      nameOf: Function.constant('apps/stage/Source/Bars.h'),
    },
    {
      from: 'the root of the disk',
      nameOf: (root: string) => {
        return `${root}/Source/Bars.h`;
      },
    },
  ])('lays out the one file it is given by its path from $from, and no other', ({ nameOf }) => {
    return Effect.gen(function* () {
      const root = yield* crampedStage();
      const { logLines, value } = yield* runFormat(root, [nameOf(root)]);
      const texts = yield* textsOf(root, ['Shaders/Bars.ush', 'Source/Bars.h']);

      assertSuccess(value, undefined);
      assert.deepStrictEqual(logLines, ['formatted Source/Bars.h']);
      assert.deepStrictEqual(texts, [CRAMPED, LAID_OUT]);
    });
  });

  it.effect('--check fails on those of the files it is given that are not laid out, and passes where they are, whatever another file holds', () => {
    return Effect.gen(function* () {
      const root = yield* crampedStage();
      const mixed = yield* runFormat(root, ['--check', 'Source/Beats.h', 'Source/Bars.h']);
      const laidOut = yield* runFormat(root, ['--check', 'Source/Beats.h']);
      const texts = yield* textsOf(root, ['Source/Bars.h']);

      assertFailure(
        mixed.value,
        SourcesUnformatted.make({
          files: ['Source/Bars.h'],
          message: 'clang-format would change Source/Bars.h: run `npm run fmt`.',
        }),
      );
      assertSuccess(laidOut.value, undefined);
      assert.deepStrictEqual(texts, [CRAMPED]);
    });
  });

  it.effect.each([
    {
      bytes: new TextEncoder().encode('#pragma once\nStructuredBuffer<vector<float, 4> > StageBars;\n'),
      file: 'Shaders/Refused.ush',
      refusal: () => {
        return SourceTokensChanged.make({
          file: 'Shaders/Refused.ush',
          line: 2,
          message:
            'Shaders/Refused.ush:2: laying out this HLSL would change it, `>` to `>>`, so no file is written. clang-format reads HLSL as C++ and may only move white space in it: write the statement another way, or take the option that rewrites it out of .clang-format.',
        });
      },
      what: 'HLSL whose tokens the layout would change',
    },
    {
      bytes: new TextEncoder().encode('const TCHAR* const Body = TEXT(R"hlsl(\n\treturn Beat * %d;\n)hlsl");\n'),
      file: 'Source/Refused.cpp',
      refusal: () => {
        return SourcePlaceholderHeld.make({
          file: 'Source/Refused.cpp',
          line: 2,
          message: 'Source/Refused.cpp:2: `%d` in HLSL that is laid out, which clang-format reads as a remainder and takes apart, so no file is written: hand the number to the expression as an input.',
        });
      },
      what: 'HLSL that holds a placeholder',
    },
    {
      bytes: Uint8Array.from([...new TextEncoder().encode(`${CRAMPED}// `), 0xe9, 0x0a]),
      file: 'Source/Refused.h',
      refusal: () => {
        return SourceUndecodable.make({
          file: 'Source/Refused.h',
          message: 'Source/Refused.h is not UTF-8, so laying it out would change its other bytes, and no file is written: save it as UTF-8.',
        });
      },
      what: 'bytes that are no UTF-8',
    },
  ])('refuses a file it is given with $what as it does in the whole source, and writes none of the files', ({ bytes, file, refusal }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* crampedStage();
      const refused = path.join(root, file);

      yield* fileSystem.writeFile(refused, bytes);

      const named = ['Source/Bars.h', file];
      const whole = yield* runFormat(root, []);
      const written = yield* runFormat(root, named);
      const checked = yield* runFormat(root, ['--check', ...named]);
      const texts = yield* textsOf(root, ['Source/Bars.h']);
      const kept = yield* fileSystem.readFile(refused);

      assertFailure(whole.value, refusal());
      assertFailure(written.value, refusal());
      assertFailure(checked.value, refusal());
      assert.deepStrictEqual(texts, [CRAMPED]);
      assert.deepStrictEqual(kept, bytes);
    });
  });

  it.effect('passes over the names of what the whole run does not read, in silence, and lays out the rest', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* crampedStage({
        '.gitignore': '/Source/Ignored.h\n/Intermediate/\n',
        'tests/Bars.h': CRAMPED,
      });

      const around = path.join(root, '../../..');

      const left = ['Intermediate/Build/Bars.h', 'Source/Bars.gen.cpp', 'Source/Bars.generated.h', 'Source/Ignored.h', 'Source/Notes.txt', 'tests/Bars.h', '../other/Bars.h', '../../../Outer.h'];

      yield* Effect.forEach(
        left,
        (file) => {
          return writeFiles(root, {
            [file]: CRAMPED,
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const names = [...left, 'apps/other/Bars.h', path.join(around, 'Outer.h'), 'Source/Gone.h', 'apps/stage/Shaders/Gone.ush', path.join(root, 'Source/Gone.cpp'), 'Source/Gone', 'Source/Bars.h/Gone.h', '../..'];
      const written = yield* runFormat(root, names);
      const checked = yield* runFormat(root, ['--check', ...names]);
      const kept = yield* textsOf(root, [...left, 'Shaders/Bars.ush', 'Source/Bars.h']);
      const among = yield* runFormat(root, [...names, 'Shaders/Bars.ush']);

      assertSuccess(written.value, undefined);
      assertSuccess(checked.value, undefined);
      assert.deepStrictEqual([...written.logLines, ...checked.logLines], []);
      assert.deepStrictEqual(kept, Array.replicate(CRAMPED, kept.length));
      assertSuccess(among.value, undefined);
      assert.deepStrictEqual(among.logLines, ['formatted Shaders/Bars.ush']);
    });
  });

  it.effect('refuses a link it is given out of Source/ as it does in the whole source, and writes nothing through it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* crampedStage();
      const elsewhere = path.join(root, '../../../elsewhere');

      yield* writeFiles(elsewhere, {
        'Bars.h': CRAMPED,
      });
      yield* fileSystem.symlink(path.join(elsewhere, 'Bars.h'), path.join(root, 'Source/Linked.h'));

      const whole = yield* runFormat(root, []);
      const named = yield* runFormat(root, ['Source/Linked.h']);
      const texts = yield* textsOf(elsewhere, ['Bars.h']);

      const refusal = SourcesLinked.make({
        links: ['Source/Linked.h'],
        message: 'links, which are neither read nor written through: Source/Linked.h. Take them out of Source/ and Shaders/, and name a file where it stands.',
      });

      assertFailure(whole.value, refusal);
      assertFailure(named.value, refusal);
      assert.deepStrictEqual(texts, [CRAMPED]);
    });
  });
});
