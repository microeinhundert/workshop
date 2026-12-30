import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { failing } from '@microeinhundert/test-kit';
import { Array, Effect, Function, MutableRef, Option, Ref, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { EngineRunFailed } from '#src/features/engine-runs/model/engine-run-failures.ts';
import type { TidyRequest } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { answering, listing, projectOf, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { printingTidy, scriptedClangTidy } from '#tests/helpers/stand-in-clang-tidy.ts';
import { CUES, LASERS, SCORE_HEADER, STOPPED_IN_HEADER } from '#tests/helpers/stand-in-compile-database.ts';

/**
 * A third source of the project, which includes the same header.
 */
const STROBES = 'Source/Perihelion/Private/Score/Strobes.cpp';

/**
 * A finding of a safely fixed check in the header the three sources include, whose fix puts a line into it.
 */
const BRACES_FINDING: StandInFinding = {
  check: 'readability-braces-around-statements',
  message: 'statement should be inside braces',
  place: `${SCORE_HEADER}:12:20`,
};

/**
 * A finding of a check left to a person, at a place.
 */
const namingAt = (place: string): StandInFinding => {
  return {
    check: 'readability-identifier-naming',
    message: "invalid case style for variable 'beam_count'",
    place,
  };
};

/**
 * What clang-tidy prints of a unit whose generated header names another line of the header than `GENERATED_BODY` is on.
 */
const STALE_REFLECTION = 'Runtime/CoreUObject/Public/UObject/ObjectMacros.h:795:43: error: a type specifier is required for all declarations [clang-diagnostic-error]\n';

/**
 * Whether a run of clang-tidy applied fixes.
 */
const isFixRun = ({ fixes }: TidyRequest) => {
  return Option.isSome(fixes);
};

/**
 * Whether a command line has the build tool write the compile database, which generates the reflection headers too.
 */
const isDatabaseRun = String.includes('-Mode=GenerateClangDatabase');

/**
 * A stand-in clang-tidy whose three sources all report {@link BRACES_FINDING} until a run applies fixes through one of
 * them, those of `sources` beside a finding of a check left to a person, at the place given.
 */
const sharingHeader = (sources: readonly string[], placeOf: (source: string, isHeaderFixed: boolean) => string) => {
  return scriptedClangTidy((request, isFixed, earlier) => {
    const isHeaderFixed = Array.some(earlier, isFixRun);

    return answering((source) => {
      const own = Array.contains(sources, source) ? [namingAt(placeOf(source, isHeaderFixed))] : [];

      if (isHeaderFixed) {
        return own;
      }

      return [BRACES_FINDING, ...own];
    })(request, isFixed);
  });
};

/**
 * The runs after the first analysis of the three sources, as `<fix or read> <file relative to the project>`.
 */
const runsAfterAnalysis = (requests: readonly TidyRequest[]) => {
  return Array.map(Array.drop(requests, 3), (request) => {
    const kind = isFixRun(request) ? 'fix' : 'read';

    return `${kind} ${String.slice(request.file, projectOf(request.file).length + 1)}`;
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command with --fix on a header many units include', (it) => {
  it.effect('fixes the header once, through the first unit that reports it, and reads that unit alone again', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* sharingHeader([], Function.identity);

      const { printed, result } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES, LASERS, STROBES]),
      });

      const asked = yield* Ref.get(requests);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(runsAfterAnalysis(asked), [`fix ${CUES}`, `read ${CUES}`]);
      assert.strictEqual(printed[0], `fixed readability-braces-around-statements through ${CUES}`);
    });
  });

  it.effect('prints what is left of a unit it did not read again', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* sharingHeader([LASERS], Function.constant(`${LASERS}:7:8`));

      const { printed } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES, LASERS, STROBES]),
      });

      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(runsAfterAnalysis(asked), [`fix ${CUES}`, `read ${CUES}`]);
      assert.deepStrictEqual(printed, [`fixed readability-braces-around-statements through ${CUES}`, `${LASERS}:7:8 readability-identifier-naming invalid case style for variable 'beam_count'`]);
    });
  });

  it.effect('reads again one of the units, not each, that report something else in the header, whose place the fix may have moved', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* sharingHeader([LASERS, STROBES], (_, isHeaderFixed) => {
        const line = isHeaderFixed ? 31 : 30;

        return `${SCORE_HEADER}:${line}:8`;
      });

      const { printed } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES, LASERS, STROBES]),
      });

      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(runsAfterAnalysis(asked), [`fix ${CUES}`, `read ${CUES}`, `read ${LASERS}`]);
      assert.deepStrictEqual(printed, [`fixed readability-braces-around-statements through ${CUES}`, `${SCORE_HEADER}:31:8 readability-identifier-naming invalid case style for variable 'beam_count'`]);
    });
  });

  it.effect('has the build tool generate the reflection headers again after the fix, which name the lines of the header, before clang-tidy reads it', () => {
    return Effect.gen(function* () {
      const generated = MutableRef.make(0);

      const { clangTidy } = yield* scriptedClangTidy((request, _, earlier) => {
        if (!Array.some(earlier, isFixRun)) {
          return answering(Function.constant([BRACES_FINDING]))(request, false);
        }

        if (MutableRef.get(generated) < 2) {
          return {
            exitCode: 1,
            output: STALE_REFLECTION,
          };
        }

        return printingTidy('');
      });

      const { result } = yield* runLint(['--fix'], clangTidy, {
        processes: (line) => {
          if (isDatabaseRun(line)) {
            MutableRef.increment(generated);
          }

          return passingTools();
        },
      });

      assertSuccess(result, undefined);
    });
  });

  it.effect('fails with EngineRunFailed where the build tool cannot generate them again, and says that they may be stale', () => {
    return Effect.gen(function* () {
      const generated = MutableRef.make(0);
      const { clangTidy, requests } = yield* sharingHeader([], Function.identity);

      const { result } = yield* runLint(['--fix'], clangTidy, {
        processes: (line) => {
          if (isDatabaseRun(line) && MutableRef.incrementAndGet(generated) === 2) {
            return failing('Error: expected a semicolon');
          }

          return passingTools();
        },
        writeDatabase: listing([CUES, LASERS, STROBES]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);
      const told = yield* TestConsole.errorLines;

      assert.instanceOf(failure, EngineRunFailed);
      assert.deepStrictEqual(runsAfterAnalysis(asked), [`fix ${CUES}`]);
      assert.include(told, STOPPED_IN_HEADER);
    });
  });

  it.effect('leaves the reflection headers as they are after a fix in a source, which no other file includes', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(
        answering((source, isFixed) => {
          if (isFixed) {
            return [];
          }

          return [
            {
              ...BRACES_FINDING,
              place: `${source}:4:2`,
            },
          ];
        }),
      );

      const { lines, result } = yield* runLint(['--fix'], clangTidy);
      const databaseRuns = Array.filter(lines, isDatabaseRun);

      assertSuccess(result, undefined);
      assert.strictEqual(databaseRuns.length, 1);
    });
  });
});
