import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { LintFindingsReported, LintUnitsFailed } from '#src/features/source-lint/model/lint-failures.ts';
import { SourceGitUnanswered } from '#src/features/sources/model/source-failures.ts';
import { LAYOUT, LAYOUT_HEADER, lintChanged, lintedStage } from '#tests/helpers/changed-lint.ts';
import { answering, findingNothing, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { CUES, LASERS, SCORE_HEADER } from '#tests/helpers/stand-in-compile-database.ts';

/**
 * A finding of a safely fixed check in a source of the project.
 */
const nullptrIn = (source: string): StandInFinding => {
  return {
    check: 'modernize-use-nullptr',
    message: 'use nullptr',
    place: `${source}:1:1`,
  };
};

/**
 * A stage whose last commit changed {@link CUES} alone.
 */
const stageWithCuesCommitted = Effect.gen(function* () {
  const root = yield* lintedStage();

  yield* writeFiles(root, {
    [CUES]: '#include "Score.h"\nint32 Cues;\n',
  });
  yield* git(root, ['commit', '--quiet', '--all', '--message', 'Cues']);

  return root;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command on what has changed since a commit', (it) => {
  it.effect('checks a unit whose change is committed, and says of how many', () => {
    return Effect.gen(function* () {
      const root = yield* stageWithCuesCommitted;
      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD~1'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [CUES]);
      assert.deepStrictEqual(printed, ['checking 1 of the 3 translation units of Source/ for what has changed since HEAD~1: 1 changed', `clang-tidy ${formatter.version} found nothing in 1 of the 3 translation units of Source/`]);
    });
  });

  it.effect('checks the units that include a header that changed, not committed yet, beside those that changed, and says how many are which', () => {
    return Effect.gen(function* () {
      const root = yield* stageWithCuesCommitted;

      yield* writeFiles(root, {
        [SCORE_HEADER]: 'class FScore;\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD~1'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [CUES, LASERS]);
      assert.deepStrictEqual(printed, ['checking 2 of the 3 translation units of Source/ for what has changed since HEAD~1: 1 changed and 1 including a changed file', `clang-tidy ${formatter.version} found nothing in 2 of the 3 translation units of Source/`]);
    });
  });

  it.effect('checks a unit git does not know yet, and those that include a header that is gone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lintedStage();

      yield* git(root, ['rm', '--quiet', '--cached', CUES]);
      yield* git(root, ['commit', '--quiet', '--message', 'Without the cues']);
      yield* fileSystem.remove(path.join(root, LAYOUT_HEADER));

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT, CUES]);
      assert.include(printed, 'checking 2 of the 3 translation units of Source/ for what has changed since HEAD: 1 changed and 1 including a changed file');
    });
  });

  it.effect('checks the units of a module whose Build.cs changed, where no other module is built on it, and no unit of another module', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        'Source/Perihelion/Private/Layout/Layout.Build.cs': 'public class Layout {}\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT]);
      assert.include(printed, 'checking 1 of the 3 translation units of Source/ for what has changed since HEAD: 1 of a module whose Build.cs changed');
    });
  });

  it.effect.each([
    {
      file: '.clang-tidy',
    },
    {
      file: 'Source/Perihelion/Perihelion.Build.cs',
    },
  ])('checks every unit where $file changed, which decides how each is analysed', ({ file }) => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        'Source/PerihelionEditor/PerihelionEditor.Build.cs': 'public class PerihelionEditor { string[] Names = { "Core", "Perihelion" }; }\n',
      });
      yield* git(root, ['add', '--all']);
      yield* git(root, ['commit', '--quiet', '--message', 'The editor module, built on the other']);

      yield* writeFiles(root, {
        [file]: 'changed\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT, CUES, LASERS]);
      assert.deepStrictEqual(printed, [
        `checking 3 of the 3 translation units of Source/ for what has changed since HEAD: every one, for the change to ${file}, which decides how each is analysed`,
        `clang-tidy ${formatter.version} found nothing in the 3 translation units of Source/`,
      ]);
    });
  });

  it.effect('passes without a run of clang-tidy where nothing a unit is made of has changed', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        'Shaders/Haze.ush': 'float Mist;\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, []);
      assert.deepStrictEqual(printed, ['nothing to check: none of the 3 translation units of Source/ has changed since HEAD, nor a file one of them includes']);
    });
  });

  it.effect('fails on a finding as the whole lint does, and names --since in the fix', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        [LAYOUT]: 'int32 Layout;\n',
      });

      const { printed, result } = yield* lintChanged(
        root,
        ['--since', 'HEAD'],
        answering((source) => {
          return [nullptrIn(source)];
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.include(printed, `${LAYOUT}:1:1 modernize-use-nullptr use nullptr`);
      deepStrictEqual(
        failure,
        LintFindingsReported.make({
          count: 1,
          message: `clang-tidy ${formatter.version} found 1 problem in 1 of the 3 translation units of Source/, listed above; \`npm run unreal:lint -- --fix --since HEAD\` fixes 1 of them, whose checks' fixes only rewrite in place, then \`npm run fmt:source\` lays the fixed code out.`,
        }),
      );
    });
  });

  it.effect('fails where clang-tidy does not finish a changed unit, and counts it among those it checked', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        [SCORE_HEADER]: 'class FScore;\n',
      });

      const { result } = yield* lintChanged(root, ['--since', 'HEAD'], ({ file }) => {
        return {
          exitCode: String.endsWith(file, 'Cues.cpp') ? 11 : 0,
          output: '',
        };
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${root}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units it checked, of the 3 of Source/:\n- clang-tidy ended with exit code 11 on ${CUES}, with no compile error among its findings.`,
        }),
      );
    });
  });

  it.effect('--fix fixes the units it checks alone', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        [LAYOUT]: 'int32 Layout;\n',
      });

      const { analysed, printed, result } = yield* lintChanged(
        root,
        ['--fix', '--since', 'HEAD'],
        answering((source, isFixed) => {
          if (isFixed) {
            return [];
          }

          return [nullptrIn(source)];
        }),
      );

      assertSuccess(result, undefined);
      assert.deepStrictEqual(analysed, [LAYOUT, LAYOUT, LAYOUT]);
      assert.include(printed, `fixed modernize-use-nullptr through ${LAYOUT}`);
    });
  });

  it.effect('fails before the build tool starts where git knows no such commit, and says what to do', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();
      const { analysed, lines, result } = yield* lintChanged(root, ['--since', 'nowhere'], findingNothing);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, SourceGitUnanswered);
      assert.include(failure.message, 'Name a commit this checkout has, and fetch it first where it is on a remote alone.');
      assert.deepStrictEqual(analysed, []);
      assert.isFalse(Array.some(lines, String.includes('GenerateClangDatabase')));
    });
  });
});
