import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { printedBy, writeFiles } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, String } from 'effect';

import { IncludesUnreadable, LintFlagsRefused, LintLimitExceeded } from '#src/features/source-lint/model/lint-failures.ts';
import { LAYOUT, lintChanged, lintedStage } from '#tests/helpers/changed-lint.ts';
import { findingNothing, runLint } from '#tests/helpers/lint-runs.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { flagRefused, stage } from '#tests/helpers/stage-runs.ts';
import { CUES, LASERS, SCORE_HEADER } from '#tests/helpers/stand-in-compile-database.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * What a lint asked for a built stage alone says in a checkout that holds none.
 */
const NOT_BUILT = 'nothing checked: this checkout holds no built stage, which `npm run unreal:build` makes';

/**
 * The folder the build's files lie in, for the module of the project's sources.
 */
const MODULE = 'Intermediate/Build/Mac/arm64/UnrealEditor/Development/Perihelion';

/**
 * Runs `lint --if-built` as at a stop in a stage of a host without the engine, where looking for clang-tidy is a
 * defect: every process it started, git's too, what it printed and how it ended.
 */
const lintedWithoutTools = Effect.fnUntraced(function* (root: string) {
  const { logLines, value } = yield* stage(['lint', '--since', 'HEAD', '--if-built']).pipe(inStage(root), withScriptedProcesses, printedBy);

  return {
    printed: logLines,
    processes: value.processes,
    result: value.result,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command at a stop', (it) => {
  it.effect.each([
    {
      files: {},
      what: 'nothing of a build',
    },
    {
      files: {
        [`${MODULE}/Cues.cpp.o.rsp`]: '-c\n',
        [`${MODULE}/Definitions.Perihelion.h`]: '#define PERIHELION_API\n',
        'Intermediate/Build/Mac/arm64/PerihelionEditor/Development/UnrealEd/SharedPCH.UnrealEd.h.d': 'SharedPCH.UnrealEd.h.gch:\n',
      },
      what: 'what a lint leaves, and a build that compiled no source',
    },
  ])('--if-built passes with one line, starting no process and looking for no tool, where the checkout holds $what', ({ files }) => {
    return Effect.gen(function* () {
      const root = yield* lintedStage([]);

      yield* writeFiles(root, {
        ...files,
        [LAYOUT]: 'int32 Layout;\n',
      });

      const { printed, processes, result } = yield* lintedWithoutTools(root);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(printed, [NOT_BUILT]);
      assert.deepStrictEqual(processes, []);
    });
  });

  it.effect('--if-built fails with IncludesUnreadable, naming the folder, where the build left something else in its place', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage([]);

      yield* writeFiles(root, {
        'Intermediate/Build': 'a file where the folder goes',
      });

      const { result } = yield* lintedWithoutTools(root);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, IncludesUnreadable);
      assert.include(failure.message, `${root}/Intermediate/Build, which tells what a translation unit includes, cannot be read: `);
    });
  });

  it.effect('lints a built stage with both flags as without them, where the change reaches as many units as --at-most allows', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        [SCORE_HEADER]: 'class FScore;\n',
      });

      const bare = yield* lintChanged(root, ['--since', 'HEAD'], findingNothing);
      const stopped = yield* lintChanged(root, ['--since', 'HEAD', '--if-built', '--at-most', '2'], findingNothing);

      assertSuccess(stopped.result, undefined);
      assert.deepStrictEqual(stopped.analysed, [CUES, LASERS]);
      assert.deepStrictEqual(stopped.printed, bare.printed);
      assert.isTrue(Array.some(stopped.lines, String.includes('GenerateClangDatabase')));
    });
  });

  it.effect('--at-most fails before any unit is analysed where the change reaches more, naming both counts, why those and the command to run by hand', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();

      yield* writeFiles(root, {
        [CUES]: '#include "Score.h"\nint32 Cues;\n',
        [SCORE_HEADER]: 'class FScore;\n',
      });

      const { analysed, printed, result } = yield* lintChanged(root, ['--since', 'HEAD', '--at-most', '1'], findingNothing);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintLimitExceeded.make({
          limit: 1,
          message: `This lint would check 2 of the 3 translation units of Source/ for what has changed since HEAD: 1 changed and 1 including a changed file. That is more than the 1 of --at-most, so it checked none: a stop does not lint that many. Lint them by hand in ${root}: \`npm run unreal:lint -- --since HEAD\`.`,
          units: 2,
        }),
      );
      assert.deepStrictEqual(analysed, []);
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('--at-most holds the whole source to the number too, where no commit is given', () => {
    return Effect.gen(function* () {
      const root = yield* lintedStage();
      const exceeded = yield* lintChanged(root, ['--at-most', '2'], findingNothing);
      const failure = yield* Effect.flip(Effect.fromResult(exceeded.result));

      assert.instanceOf(failure, LintLimitExceeded);
      assert.strictEqual(failure.message, `This lint would check the 3 translation units of Source/. That is more than the 2 of --at-most, so it checked none: a stop does not lint that many. Lint them by hand in ${root}: \`npm run unreal:lint\`.`);
      assert.deepStrictEqual(exceeded.analysed, []);

      const within = yield* lintChanged(root, ['--at-most', '3'], findingNothing);

      assertSuccess(within.result, undefined);
      assert.deepStrictEqual(within.printed, [`clang-tidy ${formatter.version} found nothing in the 3 translation units of Source/`]);
    });
  });

  it.effect.each([
    {
      flags: ['--fix', '--if-built', '--since', 'HEAD'],
      message: 'Leave out --if-built with --fix, since a lint at a stop only checks: write `npm run unreal:lint -- --fix --since HEAD`.',
    },
    {
      flags: ['--fix', '--at-most', '2'],
      message: 'Leave out --at-most with --fix, since a lint at a stop only checks: write `npm run unreal:lint -- --fix`.',
    },
    {
      flags: ['--fix', '--at-most', '2', '--if-built', '--since', 'HEAD'],
      message: 'Leave out --if-built and --at-most with --fix, since a lint at a stop only checks: write `npm run unreal:lint -- --fix --since HEAD`.',
    },
  ])('refuses $flags before anything starts, and says what to write instead', ({ flags, message }) => {
    return Effect.gen(function* () {
      const { value } = yield* stage(['lint', ...flags]).pipe(inStage('/no/stage'), withScriptedProcesses, printedBy);
      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      deepStrictEqual(
        failure,
        LintFlagsRefused.make({
          message,
        }),
      );
      assert.deepStrictEqual(value.processes, []);
    });
  });

  it.effect('refuses an --at-most of no unit', () => {
    return Effect.gen(function* () {
      const { result } = yield* runLint(['--at-most', '0'], {
        find: Effect.die(new Error('a refused lint looked for clang-tidy')),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'lint'], {
          expected: 'Expected 1 or more',
          option: 'at-most',
          value: '0',
        }),
      );
    });
  });
});
