import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Duration, Effect, Fiber, Function, MutableRef, Option, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import type { TidyRequest, TidyRun } from '#src/shared/model/clang-tidy-port.ts';
import { ClangTidyTimedOut, LintUnitsFailed } from '#src/shared/model/lint-failures.ts';
import { CUES, LASERS, SCORE_HEADER } from '#tests/helpers/lint-fixtures.ts';
import { answering, projectOf, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { passingTools } from '#tests/helpers/stage-fixtures.ts';

/**
 * A finding of a safely fixed check in the header both sources include.
 */
const BRACES_FINDING: StandInFinding = {
  check: 'readability-braces-around-statements',
  message: 'statement should be inside braces',
  place: `${SCORE_HEADER}:12:20`,
};

/**
 * How long on the test clock a stand-in fix run waits, which the test never moves the clock past.
 */
const UNENDING_RUN = Duration.minutes(5);

/**
 * A stand-in clang-tidy that finds {@link BRACES_FINDING} through both sources, and whose runs that apply fixes end as
 * `fixing` says.
 */
const fixingClangTidy = (fixing: (request: TidyRequest) => Effect.Effect<TidyRun, ClangTidyTimedOut>) => {
  return ClangTidy.of({
    find: Effect.succeed({
      run: (request) => {
        if (Option.isSome(request.fixes)) {
          return fixing(request);
        }

        return Effect.succeed(answering(Function.constant([BRACES_FINDING]))(request, false));
      },
      version: formatter.version,
    }),
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command with --fix stopped part way through a header', (it) => {
  it.effect('has the reflection headers generated again after a fix run its deadline stopped, which may have written the header, before clang-tidy goes through the next unit', () => {
    return Effect.gen(function* () {
      const steps = MutableRef.make<readonly string[]>([]);

      const clangTidy = fixingClangTidy((request) => {
        const source = String.slice(request.file, projectOf(request.file).length + 1);

        MutableRef.update(steps, Array.append(`fix ${source}`));

        return Effect.fail(
          ClangTidyTimedOut.make({
            file: request.file,
            message: `clang-tidy did not finish ${source}.`,
          }),
        );
      });

      const { result } = yield* runLint(['--fix'], clangTidy, {
        processes: (line) => {
          if (String.includes(line, '-Mode=GenerateClangDatabase')) {
            MutableRef.update(steps, Array.append('generate'));
          }

          return passingTools();
        },
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, LintUnitsFailed);
      assert.deepStrictEqual(MutableRef.get(steps), ['generate', `fix ${CUES}`, 'generate', `fix ${LASERS}`, 'generate']);
    });
  });

  it.effect('says that they may be stale, and which command renews them, where the lint is interrupted in a fix run', () => {
    return Effect.gen(function* () {
      const clangTidy = fixingClangTidy(() => {
        return Effect.andThen(Effect.sleep(UNENDING_RUN), Effect.never);
      });

      const fiber = yield* forkUntilSleeping(runLint(['--fix'], clangTidy), UNENDING_RUN);

      yield* Fiber.interrupt(fiber);

      const told = yield* TestConsole.errorLines;

      assert.deepStrictEqual(told, [`The lint stopped while it fixed a header through ${CUES}, so the reflection headers may be stale, and clang-tidy then reports errors that are none: run \`npm run unreal:build\`, which generates them again.`]);
    });
  });
});
