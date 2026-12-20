import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Deferred, Effect, Exit, Fiber, Number, Option, Ref, String } from 'effect';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { LINT_CONCURRENCY } from '#src/shared/lib/source-lint.ts';
import type { TidyRequest } from '#src/shared/model/clang-tidy-port.ts';
import { CUES, LASERS, printingTidy, scriptedClangTidy } from '#tests/helpers/lint-fixtures.ts';
import { answering, findingNothing, listing, projectOf, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';

/**
 * A header both stand-in sources include.
 */
const SCORE_HEADER = 'Source/Perihelion/Private/Score/Score.h';

/**
 * A finding in a header both stand-in sources include, which each of their runs reports.
 */
const HEADER_FINDING: StandInFinding = {
  check: 'modernize-use-override',
  message: "'virtual' is redundant since the function is already declared 'override'",
  place: `${SCORE_HEADER}:12:3`,
};

/**
 * A finding of an unsafely fixed check in {@link CUES}.
 */
const NAMING_FINDING: StandInFinding = {
  check: 'readability-identifier-naming',
  message: "invalid case style for variable 'beam_count'",
  place: `${CUES}:7:8`,
};

/**
 * The sources of a project with as many translation units as the given count, two more than the lint runs at once.
 */
const MANY_SOURCES = Array.makeBy(LINT_CONCURRENCY + 2, (index) => {
  return `Source/Perihelion/Private/Score/Unit${index}.cpp`;
});

/**
 * A clang-tidy whose runs take turns with the other fibers before they answer, finding nothing, and the most runs it
 * had going at once.
 */
const overlappingClangTidy = Effect.gen(function* () {
  const running = yield* Ref.make(0);
  const most = yield* Ref.make(0);

  /**
   * Counts the run as going, takes turns with the other fibers, and answers that it found nothing.
   */
  const run = Effect.fnUntraced(function* () {
    const now = yield* Ref.updateAndGet(running, Number.increment);

    yield* Ref.update(most, Number.max(now));
    yield* Effect.yieldNow.pipe(
      Effect.repeat({
        times: LINT_CONCURRENCY,
      }),
    );
    yield* Ref.update(running, Number.decrement);

    return printingTidy('');
  });

  return {
    clangTidy: ClangTidy.of({
      find: Effect.succeed({
        run,
        version: formatter.version,
      }),
    }),
    most,
  };
});

/**
 * The requests of the runs that applied fixes, as `<file relative to the project> <checks>`.
 */
const fixRequestsOf = (requests: readonly TidyRequest[]) => {
  return Array.flatMap(requests, ({ file, fixes }) => {
    return Option.toArray(
      Option.map(fixes, (checks) => {
        return `${String.slice(file, projectOf(file).length + 1)} ${Array.join(checks, ',')}`;
      }),
    );
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command', (it) => {
  it.effect("has the build tool write the compile database, analyses the project's own translation units over their spelled-out arguments, and passes where clang-tidy finds nothing", () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(findingNothing);
      const { engine, lines, printed, project, result } = yield* runLint([], clangTidy);
      const analysed = yield* readJson(`${project}/Intermediate/Lint/Analysis`, 'compile_commands.json');
      const asked = yield* Ref.get(requests);

      assert.strictEqual(result._tag, 'Success');
      assert.include(lines, `${engine}/Engine/Build/BatchFiles/Mac/Build.sh PerihelionEditor Mac Development -Project=${project}/Perihelion.uproject -Mode=GenerateClangDatabase -OutputDir=${project}/Intermediate/Lint -WaitMutex`);
      assert.deepStrictEqual(analysed, [
        {
          arguments: ['/usr/bin/clang++', '-std=c++20', '-IRuntime/Core/Public', `${project}/${CUES}`],
          directory: `${project}/Intermediate/Lint`,
          file: `${project}/${CUES}`,
        },
        {
          arguments: ['/usr/bin/clang++', '-std=c++20', '-IRuntime/Core/Public', `${project}/${LASERS}`],
          directory: `${project}/Intermediate/Lint`,
          file: `${project}/${LASERS}`,
        },
      ]);
      assert.deepStrictEqual(
        Array.sort(
          Array.map(asked, ({ database, file, fixes }) => {
            return `${database} ${file} ${Option.isSome(fixes)}`;
          }),
          String.Order,
        ),
        [`${project}/Intermediate/Lint/Analysis ${project}/${CUES} false`, `${project}/Intermediate/Lint/Analysis ${project}/${LASERS} false`],
      );
      assert.deepStrictEqual(printed, [`clang-tidy ${formatter.version} found nothing in the 2 translation units of Source/`]);
    });
  });

  it.effect('prints each finding as `file:line:column check message`, once and in the order of its place, and fails with LintFindingsReported', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(
        answering((source) => {
          if (source !== CUES) {
            return [HEADER_FINDING];
          }

          return [
            HEADER_FINDING,
            {
              check: 'bugprone-signed-bitwise',
              message: 'use of a signed integer operand with a binary bitwise operator',
              place: `${CUES}:40:9`,
            },
          ];
        }),
      );

      const { printed, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'LintFindingsReported');
      assert.include(failure.message, 'found 2 problems');
      assert.include(failure.message, '`npm run unreal:lint -- --fix` fixes 1 of them');
      assert.deepStrictEqual(printed, [
        `${CUES}:40:9 bugprone-signed-bitwise use of a signed integer operand with a binary bitwise operator`,
        `${SCORE_HEADER}:12:3 modernize-use-override 'virtual' is redundant since the function is already declared 'override'`,
      ]);
    });
  });

  it.effect('with --fix applies the fixes of the safely fixed checks alone, to the units that report one, and fails with what is left', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(
        answering((source, isFixed) => {
          if (source !== CUES) {
            return [
              {
                check: 'misc-use-internal-linkage',
                message: "function 'Sweep' can be made static or moved into an anonymous namespace",
                place: `${LASERS}:3:7`,
              },
            ];
          }

          if (isFixed) {
            return [NAMING_FINDING];
          }

          return [
            NAMING_FINDING,
            {
              check: 'modernize-use-nullptr',
              message: 'use nullptr',
              place: `${CUES}:20:3`,
            },
          ];
        }),
      );

      const { printed, result } = yield* runLint(['--fix'], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(fixRequestsOf(asked), [`${CUES} modernize-use-nullptr`]);
      assert.strictEqual(failure._tag, 'LintFindingsReported');
      assert.include(failure.message, 'found 2 problems');
      assert.notInclude(failure.message, '--fix');
      assert.deepStrictEqual(printed, [
        `fixed modernize-use-nullptr through ${CUES}`,
        `${CUES}:7:8 readability-identifier-naming invalid case style for variable 'beam_count'`,
        `${LASERS}:3:7 misc-use-internal-linkage function 'Sweep' can be made static or moved into an anonymous namespace`,
      ]);
    });
  });

  it.effect('runs no more translation units at once than its concurrency bound', () => {
    return Effect.gen(function* () {
      const { clangTidy, most } = yield* overlappingClangTidy;

      const { result } = yield* runLint([], clangTidy, {
        writeDatabase: listing(MANY_SOURCES),
      });

      assert.strictEqual(result._tag, 'Success');
      const mostAtOnce = yield* Ref.get(most);

      assert.strictEqual(mostAtOnce, LINT_CONCURRENCY);
    });
  });

  it.effect('interrupts the runs of clang-tidy under way when the lint is interrupted', () => {
    return Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const starts = yield* Ref.make(0);
      const stopped = yield* Ref.make(0);

      /**
       * Counts a run as started, and completes `started` once both units' runs are under way.
       */
      const countStart = Effect.flatMap(Ref.updateAndGet(starts, Number.increment), (count) => {
        if (count < 2) {
          return Effect.void;
        }

        return Deferred.succeed(started, undefined);
      });

      const clangTidy = ClangTidy.of({
        find: Effect.succeed({
          run: () => {
            return countStart.pipe(
              Effect.andThen(Effect.never),
              Effect.onInterrupt(() => {
                return Ref.update(stopped, Number.increment);
              }),
            );
          },
          version: formatter.version,
        }),
      });

      const fiber = yield* Effect.forkChild(runLint([], clangTidy));

      yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);

      const exit = yield* Fiber.await(fiber);

      assert.isTrue(Exit.hasInterrupts(exit));
      const interrupted = yield* Ref.get(stopped);

      assert.strictEqual(interrupted, 2);
    });
  });
});
