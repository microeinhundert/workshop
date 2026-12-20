import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, HANGING, printing, type ProcessAnswer, signalled, type StartedProcess, temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Context, Duration, Effect, Fiber, Function, Layer, Match, Option, type Predicate, Ref, String, Tuple } from 'effect';
import { CliError } from 'effect/cli';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { ClangTidy, TIDY_DEADLINE } from '#src/shared/api/clang-tidy.ts';
import { OLDER_VERSION, PINNED_MAJOR } from '#tests/helpers/lint-fixtures.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * What Homebrew's clang-tidy of the pinned LLVM, the version of the pinned clang-format, prints for `--version`.
 */
const PINNED_LLVM = `Homebrew LLVM version ${formatter.version}\n  Optimized build.\n`;

/**
 * What a clang-tidy of the pinned LLVM built by LLVM itself prints for `--version`: the version below a heading.
 */
const PINNED_LLVM_UPSTREAM = `LLVM (http://llvm.org/):\n  LLVM version ${formatter.version}\n  Optimized build.\n`;

/**
 * What a clang-tidy of an older LLVM prints for `--version`.
 */
const OLDER_LLVM = `Homebrew LLVM version ${OLDER_VERSION}\n  Optimized build.\n`;

/**
 * A Homebrew root with LLVM installed (keg-only, so its clang-tidy is only in the keg's `bin`).
 */
const homebrewWithLlvm = temporaryDirectory({
  'opt/llvm/bin/clang-tidy': '',
});

/**
 * A Homebrew root without LLVM.
 */
const homebrewWithoutLlvm = temporaryDirectory({
  'bin/brew': '',
});

/**
 * `brew --prefix` naming a Homebrew root.
 */
const brewNaming = (root: string) => {
  return printing(`${root}\n`);
};

/**
 * Answers `brew --prefix` as `brew` says, a clang-tidy's `--version` with the given text, and any other command, a run
 * of clang-tidy, as `tidy` says.
 */
const homebrewAnswers = (brew: ProcessAnswer, version: string, tidy: ProcessAnswer = printing('')) => {
  return (line: string): ProcessAnswer => {
    return Match.value(line).pipe(
      Match.when('brew --prefix', Function.constant(brew)),
      Match.when(String.endsWith('clang-tidy --version'), () => {
        return printing(version);
      }),
      Match.orElse(Function.constant(tidy)),
    );
  };
};

/**
 * The clang-tidy the adapter finds, looking in the Homebrew root `brew --prefix` names and then in the given roots.
 */
const located = Effect.fnUntraced(function* (roots: readonly string[]) {
  const clangTidy = yield* Effect.map(Layer.build(ClangTidy.layerFrom(roots)), Context.get(ClangTidy));

  return yield* clangTidy.find;
}, Effect.scoped);

/**
 * The command lines of the processes started.
 */
const linesOf = (processes: readonly StartedProcess[]) => {
  return Array.map(processes, ({ line }) => {
    return line;
  });
};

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
 * The source file the runs analyse.
 */
const CUES = '/stage/Source/Perihelion/Private/Score/Cues.cpp';

/**
 * The folder of the compile database the runs read.
 */
const DATABASE = '/stage/Intermediate/Lint/Analysis';

/**
 * The command line of a command, its program and arguments joined with spaces; empty for a pipeline.
 */
const lineOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return '';
  }

  return Array.join(Array.map([command.command, ...command.args], globalThis.String), ' ');
};

/**
 * Runs an effect with its spawner wrapped so that a command whose line passes `isUnstartable` cannot be started, as
 * Node's spawn fails for a program that is not there; for an effect run under `withScriptedProcesses`.
 */
const unstartableWhere = (isUnstartable: Predicate.Predicate<string>) => {
  return Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make((command) => {
      if (isUnstartable(lineOf(command))) {
        return unspawnableSpawner.spawn(command);
      }

      return spawner.spawn(command);
    });
  });
};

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
    });
  });

  const { processes, result } = yield* withScriptedProcesses(around(ran), homebrewAnswers(brewNaming(root), PINNED_LLVM, tidy));

  return {
    lastLine: Option.getOrThrow(Array.last(linesOf(processes))),
    result,
    tidy: `${root}/opt/llvm/bin/clang-tidy`,
  };
});

layer(NodeServices.layer)('clang-tidy', (it) => {
  it.effect('finds clang-tidy in the keg of the Homebrew root brew names, not on the path, and reads its version', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { processes, result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), PINNED_LLVM));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, formatter.version);
      assert.deepStrictEqual(linesOf(processes), ['brew --prefix', `${root}/opt/llvm/bin/clang-tidy --version`]);
    });
  });

  it.effect("reads the version from the line that names it, below the heading of LLVM's own build", () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), PINNED_LLVM_UPSTREAM));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, formatter.version);
    });
  });

  it.effect('looks in the known Homebrew roots where brew itself does not run', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located(['/nowhere/homebrew', root]), homebrewAnswers(signalled('SIGKILL'), PINNED_LLVM));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, formatter.version);
    });
  });

  it.effect('fails with ClangTidyUnusable, naming `brew install llvm` and the pinned version, where no Homebrew root holds LLVM', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithoutLlvm;
      const { result } = yield* withScriptedProcesses(located([root]), homebrewAnswers(brewNaming(root), PINNED_LLVM));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyUnusable');
      assert.include(failure[CliError.userMessage], '`brew install llvm`');
      assert.include(failure[CliError.userMessage], `LLVM ${PINNED_MAJOR}`);
    });
  });

  it.effect('fails with ClangTidyUnusable, naming the version found and the version pinned, where the LLVM differs from the pinned clang-format', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), OLDER_LLVM));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyUnusable');
      assert.include(failure[CliError.userMessage], OLDER_VERSION);
      assert.include(failure[CliError.userMessage], `LLVM ${PINNED_MAJOR}`);
      assert.include(failure[CliError.userMessage], '`brew install llvm`');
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

  it.effect('fails with ClangTidyFailed, naming the file and quoting the last lines clang-tidy printed, where a signal ends it', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(Option.none(), {
        ...signalled('SIGSEGV'),
        stderr: CRASH_REPORT,
        stdout: FINDING,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyFailed');
      assert.include(failure[CliError.userMessage], CUES);
      assert.include(failure[CliError.userMessage], 'SIGSEGV');
      assert.include(failure[CliError.userMessage], '#1 clang::Sema::ActOnFinishFunctionBody');
      assert.notInclude(failure[CliError.userMessage], 'Stack dump:');
    });
  });

  it.effect('fails with ClangTidyFailed, naming the file and why, where clang-tidy cannot be started for a run', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(Option.none(), printing(''), unstartableWhere(String.endsWith(CUES)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyFailed');
      assert.include(failure[CliError.userMessage], CUES);
      assert.include(failure[CliError.userMessage], 'NotFound');
    });
  });

  it.effect('stops a run that has not finished after its deadline and fails with ClangTidyTimedOut, naming the file and the deadline', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(ranOnce(Option.none(), HANGING), TIDY_DEADLINE);

      yield* TestClock.adjust(TIDY_DEADLINE);

      const { result } = yield* Fiber.join(fiber);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyTimedOut');
      assert.include(failure[CliError.userMessage], CUES);
      assert.include(failure[CliError.userMessage], Duration.format(TIDY_DEADLINE));
    });
  });

  it.effect('gives a run that applies fixes, which writes the sources, the grace of a writer to end once stopped, and an analysis that of a read', () => {
    return Effect.gen(function* () {
      const graces = yield* Ref.make<readonly (readonly [string, Duration.Input | undefined])[]>([]);

      yield* ranOnce(Option.some(['modernize-use-nullptr']), printing(''), recordingGraces(graces));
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

  it.effect("fails with ClangTidyNotRunnable, keeping the platform's reason, where clang-tidy cannot be started for its version", () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]).pipe(unstartableWhere(String.endsWith('clang-tidy --version'))), homebrewAnswers(brewNaming(root), PINNED_LLVM));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyNotRunnable');
      assert.include(failure[CliError.userMessage], `${root}/opt/llvm/bin/clang-tidy`);
      assert.include(failure[CliError.userMessage], 'NotFound');
      assert.notInclude(failure[CliError.userMessage], 'does not name');
    });
  });
});
