import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, HANGING, printing, type ProcessAnswer, signalled, temporaryDirectory } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Duration, Effect, Fiber, Function, Option, Ref, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { ClangTidyFailed, ClangTidyTimedOut, ClangTidyUnusable } from '#src/shared/model/lint-failures.ts';
import { brewNaming, homebrewAnswers, homebrewWithLlvm, lineOf, linesOf, located, lostWhere, PINNED_LLVM, unstartableWhere } from '#tests/helpers/homebrew-fixtures.ts';
import { OLDER_VERSION, PINNED_MAJOR } from '#tests/helpers/lint-fixtures.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * How long the lint gives a run of clang-tidy over one translation unit, as the stage's README says.
 */
const TIDY_DEADLINE = Duration.minutes(10);

/**
 * What a clang-tidy of an older LLVM prints for `--version`.
 */
const OLDER_LLVM = `Homebrew LLVM version ${OLDER_VERSION}\n  Optimized build.\n`;

/**
 * A Homebrew root without LLVM.
 */
const homebrewWithoutLlvm = temporaryDirectory({
  'bin/brew': '',
});

/**
 * A finding as clang-tidy prints it.
 */
const FINDING = '/stage/Source/Perihelion/Private/Score/Cues.cpp:1:1: warning: redundant void [modernize-redundant-void-arg]\n';

/**
 * What clang-tidy prints to standard error where the unit has compiler errors.
 */
const COMPILER_ERRORS = '1 error generated.\nError while processing /stage/Source/Perihelion/Private/Score/Cues.cpp.\n';

/**
 * What clang-tidy prints to standard error when it crashes: the stack dump, whose last lines name where it crashed.
 */
const CRASH_REPORT = `Stack dump:\n${Array.join(
  Array.makeBy(30, (frame) => {
    return `#${30 - frame} clang::Frame${frame}`;
  }),
  '\n',
)}\n#1 clang::Sema::ActOnFinishFunctionBody\n#0 llvm::sys::PrintStackTrace\n`;

/**
 * The project the runs analyse a source file of.
 */
const PROJECT = '/stage';

/**
 * The source file the runs analyse, relative to {@link PROJECT}, as a failure names it.
 */
const CUES_IN_PROJECT = 'Source/Perihelion/Private/Score/Cues.cpp';

/**
 * The source file the runs analyse.
 */
const CUES = `${PROJECT}/${CUES_IN_PROJECT}`;

/**
 * The folder of the compile database the runs read.
 */
const DATABASE = '/stage/Intermediate/Lint/Analysis';

/**
 * The checks whose fixes a run that applies fixes applies.
 */
const NULLPTR_FIX = Option.some(['modernize-use-nullptr']);

/**
 * What the failure of a run that applied fixes says where it may have stopped part way through writing the file.
 */
const PARTLY_FIXED = ` It was applying fixes, so ${CUES_IN_PROJECT} may be partly fixed: review it with \`git diff\` before \`npm run fmt:source\` lays it out.`;

/**
 * How a failure says the unit was not finished.
 */
const NOT_FINISHED = `clang-tidy did not finish ${CUES_IN_PROJECT}`;

/**
 * How a failure says to install the clang-tidy of the pinned LLVM.
 */
const INSTALL = `install it with \`brew install llvm\` (\`brew install llvm@${PINNED_MAJOR}\` once Homebrew's llvm has moved past LLVM ${PINNED_MAJOR}).`;

/**
 * The last 20 lines of {@link CRASH_REPORT}, which a failure quotes.
 */
const CRASH_TAIL = Array.join(
  [
    ...Array.makeBy(18, (line) => {
      return `#${18 - line} clang::Frame${line + 12}`;
    }),
    '#1 clang::Sema::ActOnFinishFunctionBody',
    '#0 llvm::sys::PrintStackTrace',
  ],
  '\n',
);

/**
 * Runs an effect with its spawner wrapped to record, for each command, its line and the grace it gets to end once
 * stopped (`forceKillAfter`); for an effect run under `withScriptedProcesses`.
 */
const recordingGraces = (graces: Ref.Ref<readonly (readonly [string, Duration.Input | undefined])[]>) => {
  return Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make((command) => {
      const grace = ChildProcess.isStandardCommand(command) ? command.options.forceKillAfter : undefined;

      return Effect.andThen(Ref.update(graces, Array.append(Tuple.make(lineOf(command), grace))), spawner.spawn(command));
    });
  });
};

/**
 * Runs the clang-tidy found in a Homebrew root once, as the request says, its own run answering as `tidy` says, with
 * its spawner wrapped as `around` says: what the run answered, and the command line it started last.
 */
const ranOnce = Effect.fnUntraced(function* (
  fixes: Option.Option<readonly string[]>,
  tidy: ProcessAnswer,
  around: <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Failure, ChildProcessSpawner.ChildProcessSpawner | Requirements> = Function.identity,
) {
  const root = yield* homebrewWithLlvm;

  const ran = Effect.flatMap(located([]), (clangTidy) => {
    return clangTidy.run({
      database: DATABASE,
      file: CUES,
      fixes,
      root: PROJECT,
    });
  });

  const { processes, result } = yield* withScriptedProcesses(around(ran), homebrewAnswers(brewNaming(root), printing(PINNED_LLVM), tidy));

  return {
    lastLine: Option.getOrThrow(Array.last(linesOf(processes))),
    result,
    tidy: `${root}/opt/llvm/bin/clang-tidy`,
  };
});

/**
 * Runs a clang-tidy that has not finished after its deadline once, as the request says: how it failed.
 */
const timedOutOnce = Effect.fnUntraced(function* (fixes: Option.Option<readonly string[]>) {
  const fiber = yield* forkUntilSleeping(ranOnce(fixes, HANGING), TIDY_DEADLINE);

  yield* TestClock.adjust(TIDY_DEADLINE);

  const { result } = yield* Fiber.join(fiber);

  return yield* Effect.flip(Effect.fromResult(result));
});

layer(NodeServices.layer)('clang-tidy', (it) => {
  it.effect('finds clang-tidy in the keg of the Homebrew root brew names, not on the path, and reads its version', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { processes, result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), printing(PINNED_LLVM)));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, formatter.version);
      assert.deepStrictEqual(linesOf(processes), ['brew --prefix', `${root}/opt/llvm/bin/clang-tidy --version`]);
    });
  });

  it.effect('looks in the known Homebrew roots where brew itself does not run', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located(['/nowhere/homebrew', root]), homebrewAnswers(signalled('SIGKILL'), printing(PINNED_LLVM)));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, formatter.version);
    });
  });

  it.effect('fails with ClangTidyUnusable, naming `brew install llvm` and the pinned version, where no Homebrew root holds LLVM', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithoutLlvm;
      const { result } = yield* withScriptedProcesses(located([root]), homebrewAnswers(brewNaming(root), printing(PINNED_LLVM)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyUnusable.make({
          message: `clang-tidy of LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format, is not installed: ${INSTALL}`,
        }),
      );
    });
  });

  it.effect('fails with ClangTidyUnusable, naming the version found and the version pinned, where the LLVM differs from the pinned clang-format', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), printing(OLDER_LLVM)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyUnusable.make({
          message: `${root}/opt/llvm/bin/clang-tidy is LLVM ${OLDER_VERSION}, and the lint needs LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format: ${INSTALL}`,
        }),
      );
    });
  });

  it.effect('analyses one translation unit against the compile database, printing only what it finds', () => {
    return Effect.gen(function* () {
      const { lastLine, result, tidy } = yield* ranOnce(Option.none(), printing(FINDING));
      const run = yield* Effect.fromResult(result);

      assert.deepStrictEqual(run, {
        exitCode: 0,
        output: FINDING,
      });

      assert.strictEqual(lastLine, `${tidy} -p ${DATABASE} --quiet ${CUES}`);
    });
  });

  it.effect('answers the exit code clang-tidy ends with and what it printed to standard error after its findings', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(Option.none(), {
        exitCode: 1,
        stderr: COMPILER_ERRORS,
        stdout: FINDING,
      });

      const run = yield* Effect.fromResult(result);

      assert.deepStrictEqual(run, {
        exitCode: 1,
        output: String.concat(FINDING, COMPILER_ERRORS),
      });
    });
  });

  it.effect('applies the fixes of the named checks alone', () => {
    return Effect.gen(function* () {
      const { lastLine, tidy } = yield* ranOnce(Option.some(['modernize-use-nullptr', 'modernize-use-override']), printing(''));

      assert.strictEqual(lastLine, `${tidy} -p ${DATABASE} --quiet --checks=-*,modernize-use-nullptr,modernize-use-override --fix ${CUES}`);
    });
  });

  it.effect('fails with ClangTidyFailed, naming the file in the project and quoting the last lines clang-tidy printed, where a signal ends it', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(Option.none(), {
        ...signalled('SIGSEGV'),
        stderr: CRASH_REPORT,
        stdout: FINDING,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyFailed.make({
          file: CUES,
          message: `${NOT_FINISHED}: it was ended by SIGSEGV.`,
          output: CRASH_TAIL,
        }),
      );
    });
  });

  it.effect('fails with ClangTidyFailed, naming the file and why, where clang-tidy cannot be started for a run', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(NULLPTR_FIX, printing(''), unstartableWhere(String.endsWith(CUES)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyFailed.make({
          file: CUES,
          message: `${NOT_FINISHED}: it could not be run: NotFound: ChildProcess.spawn.`,
          output: '',
        }),
      );
    });
  });

  it.effect('stops a run that has not finished after its deadline and fails with ClangTidyTimedOut, naming the file and the deadline', () => {
    return Effect.gen(function* () {
      const failure = yield* timedOutOnce(Option.none());

      deepStrictEqual(
        failure,
        ClangTidyTimedOut.make({
          file: CUES,
          message: `${NOT_FINISHED}: it had not finished after ${Duration.format(TIDY_DEADLINE)}. The lint stops a translation unit after ${Duration.format(TIDY_DEADLINE)}.`,
        }),
      );
    });
  });

  it.effect('says that a run applying fixes that a signal, its deadline or a lost process ended may have left the file partly fixed, to review before laying it out', () => {
    return Effect.gen(function* () {
      const { result: signalledRun } = yield* ranOnce(NULLPTR_FIX, signalled('SIGKILL'));
      const { result: lostRun } = yield* ranOnce(NULLPTR_FIX, printing(''), lostWhere(String.endsWith(CUES)));
      const timedOut = yield* timedOutOnce(NULLPTR_FIX);
      const failures = [yield* Effect.flip(Effect.fromResult(signalledRun)), yield* Effect.flip(Effect.fromResult(lostRun)), timedOut];

      deepStrictEqual(failures, [
        ClangTidyFailed.make({
          file: CUES,
          message: `${NOT_FINISHED}: it was ended by SIGKILL.${PARTLY_FIXED}`,
          output: '',
        }),
        ClangTidyFailed.make({
          file: CUES,
          message: `${NOT_FINISHED}: it was lost: Unknown: ChildProcess.exitCode: the child was lost.${PARTLY_FIXED}`,
          output: '',
        }),
        ClangTidyTimedOut.make({
          file: CUES,
          message: `${NOT_FINISHED}: it had not finished after ${Duration.format(TIDY_DEADLINE)}. The lint stops a translation unit after ${Duration.format(TIDY_DEADLINE)}.${PARTLY_FIXED}`,
        }),
      ]);
    });
  });

  it.effect('gives a run that applies fixes, which writes the sources, the grace of a writer to end once stopped, and an analysis that of a read', () => {
    return Effect.gen(function* () {
      const graces = yield* Ref.make<readonly (readonly [string, Duration.Input | undefined])[]>([]);

      yield* ranOnce(NULLPTR_FIX, printing(''), recordingGraces(graces));
      yield* ranOnce(Option.none(), printing(''), recordingGraces(graces));

      const recorded = yield* Ref.get(graces);

      const runs = Array.filter(recorded, ([line]) => {
        return String.endsWith(line, CUES);
      });

      assert.deepStrictEqual(
        Array.map(runs, ([, grace]) => {
          return grace;
        }),
        [WRITE_GRACE, PROCESS_GRACE],
      );
    });
  });
});
