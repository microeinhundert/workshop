import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { writeFiles } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Context, Effect, FileSystem, Function, Path, Predicate } from 'effect';

import { IncludesUnreadable } from '#src/features/source-lint/model/lint-failures.ts';
import { LAYOUT, LAYOUT_HEADER, lintChanged, lintChanging, lintedStage, withDependencyFiles } from '#tests/helpers/changed-lint.ts';
import { findingNothing } from '#tests/helpers/lint-runs.ts';
import { CUES, dependencyFileOf, LASERS } from '#tests/helpers/stand-in-compile-database.ts';

/**
 * What the lint says of units whose includes it cannot tell, behind how many they are.
 */
const UNTOLD = 'whose includes no up-to-date dependency file of the build tells (`npm run unreal:build` writes them)';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command on what has changed since a commit, by what the build tells of includes', (it) => {
  it.effect('checks every unit, and says why, where no build has written which files the units include', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage([]);

      yield* writeFiles(root, {
        [LAYOUT]: 'int32 Layout;\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT, CUES, LASERS]);
      assert.deepStrictEqual(printed, [`checking 3 of the 3 translation units of Source/ for what has changed since HEAD: 1 changed and 2 ${UNTOLD}`, `clang-tidy ${formatter.version} found nothing in the 3 translation units of Source/`]);
    });
  });

  it.effect.each([
    {
      stated: (text: string) => {
        return text;
      },
      what: 'is older than a file it names',
      writtenAt: 1000,
    },
    {
      stated: (text: string, root: string) => {
        return `${text}  ${root}/Source/Perihelion/Public/Gone.h\n`;
      },
      what: 'names a file that is not there',
    },
    {
      stated: Function.constant(''),
      what: 'is cut short',
    },
  ])('checks a unit whose dependency file $what, since it may hide an include', ({ stated, writtenAt }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lintedStage();
      const dependencyFile = path.join(root, dependencyFileOf(LAYOUT));
      const text = yield* fileSystem.readFileString(dependencyFile);

      yield* fileSystem.writeFileString(dependencyFile, stated(text, root));

      if (Predicate.isNotUndefined(writtenAt)) {
        yield* fileSystem.utimes(dependencyFile, writtenAt, writtenAt);
      }

      const { analysed, printed } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assert.deepStrictEqual(analysed, [LAYOUT]);
      assert.include(printed, `checking 1 of the 3 translation units of Source/ for what has changed since HEAD: 1 ${UNTOLD}`);
    });
  });

  it.effect('checks the units that include a header changed and built again while the build tool wrote its database', () => {
    return Effect.gen(function* () {
      const files = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
      const root = yield* lintedStage();

      const editedAndBuilt = writeFiles(root, {
        [LAYOUT_HEADER]: 'class FStageLayout;\n',
      }).pipe(Effect.andThen(withDependencyFiles(root, [CUES, LASERS, LAYOUT])), Effect.provideContext(files), Effect.orDie);

      const { analysed, result } = yield* lintChanging(root, {
        answer: findingNothing,
        flags: ['--since', 'HEAD'],
        meanwhile: editedAndBuilt,
      });

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT]);
    });
  });

  it.effect('fails with IncludesUnreadable, naming the file, where a dependency file is there and cannot be read', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage([CUES, LASERS]);
      const dependencyFile = `${root}/${dependencyFileOf(LAYOUT)}`;

      yield* writeFiles(root, {
        [`${dependencyFileOf(LAYOUT)}/a folder where the file goes`]: '',
      });

      const { result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      // Node gives EISDIR for a folder read as a file, which Effect names BadResource.
      deepStrictEqual(
        failure,
        IncludesUnreadable.make({
          message: `${dependencyFile}, which tells what a translation unit includes, cannot be read: BadResource: FileSystem.readFile (${dependencyFile})`,
        }),
      );
    });
  });
});
