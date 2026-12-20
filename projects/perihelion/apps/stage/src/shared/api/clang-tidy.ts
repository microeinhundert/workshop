import { PROCESS_GRACE, type ProcessUnfinished, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Context, Duration, Effect, FileSystem, Function, Layer, Match, Option, Path, Schema, SchemaTransformation, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { ClangTidyPort, FoundClangTidy, TidyRequest, TidyRun } from '#src/shared/model/clang-tidy-port.ts';
import { ClangTidyFailed, ClangTidyNotRunnable, ClangTidyTimedOut, ClangTidyUnsearchable, ClangTidyUnusable } from '#src/shared/model/lint-failures.ts';
import { outputTail } from '#src/shared/model/lint-finding.ts';

/**
 * The major version of the LLVM the workspace pins: the pinned clang-format's (`@wasm-fmt/clang-format`, whose version
 * is LLVM's), so the formatter and the lint parse the C++ alike and one pin moves both.
 */
const PINNED_MAJOR = Array.headNonEmpty(String.split(formatter.version, '.'));

/**
 * The Homebrew roots of the Mac, for Apple silicon and for Intel, where clang-tidy is looked for when `brew` itself
 * does not answer.
 */
const KNOWN_HOMEBREW_ROOTS = ['/opt/homebrew', '/usr/local'];

/**
 * The formulas of Homebrew that hold clang-tidy, the pinned major's own first: `llvm` is keg-only, so its clang-tidy is
 * only in the keg's `bin` and never on the path.
 */
const LLVM_FORMULAS = [`llvm@${PINNED_MAJOR}`, 'llvm'];

/**
 * The line in which a clang-tidy prints its version of LLVM for `--version` (`Homebrew LLVM version 23.1.7`), with
 * whatever a build of its own adds after the three numbers (`23.1.7git`, `23.1.7-rc2`, `23.1.7.1`); a digit right after
 * the third number belongs to it (`23.1.70` is patch 70).
 */
const VersionLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LLVM version ', Schema.Int, '.', Schema.Int, '.', Schema.Int, Schema.String]), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as the version line, none where it is not one.
 */
const decodeVersionLine = Schema.decodeOption(VersionLine);

/**
 * The version of LLVM a clang-tidy prints for `--version`, none where no line names one.
 */
const printedVersion = (printed: string) => {
  return Array.findFirst(String.split(printed, '\n'), (line) => {
    return Option.map(decodeVersionLine(line), (parts) => {
      return `${Tuple.get(parts, 2)}.${Tuple.get(parts, 4)}.${Tuple.get(parts, 6)}`;
    });
  });
};

/**
 * How long a run of clang-tidy over one translation unit may take before it is stopped: the stage's heaviest unit, with
 * the engine's headers and the static analyzer, takes about a minute on the M2 Max, eight at a time.
 */
export const TIDY_DEADLINE = Duration.minutes(10);

/**
 * How long `brew --prefix` and `clang-tidy --version` may take before they are stopped: each answers in well under a
 * second.
 */
const QUERY_DEADLINE = Duration.seconds(30);

/**
 * What to run where clang-tidy is missing or of another LLVM.
 */
const INSTALL_STEP = `install it with \`brew install llvm\` (\`brew install llvm@${PINNED_MAJOR}\` once Homebrew's llvm has moved past LLVM ${PINNED_MAJOR})`;

/**
 * What a process printed, standard output first.
 */
const printedBy = ({ stderr, stdout }: { readonly stderr: string; readonly stdout: string }) => {
  return String.concat(stdout, stderr);
};

/**
 * The Homebrew root `brew --prefix` names, none where `brew` does not run or answers nothing.
 */
const brewRoot = runBoundedProcess(
  ChildProcess.make('brew', ['--prefix'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  }),
  QUERY_DEADLINE,
).pipe(
  Effect.map(({ stdout }) => {
    return Option.liftPredicate(String.trim(stdout), String.isNonEmpty);
  }),
  Effect.orElseSucceed(Option.none<string>),
);

/**
 * Every clang-tidy of Homebrew that is on the machine, in the order looked for: the root `brew` names first, then the
 * given roots, each with the formulas of {@link LLVM_FORMULAS}.
 */
const installedClangTidies = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const named = yield* brewRoot;
  const roots = Array.dedupe(Array.prependAll(knownRoots, Option.toArray(named)));

  const candidates = Array.flatMap(roots, (root) => {
    return Array.map(LLVM_FORMULAS, (formula) => {
      return path.join(root, 'opt', formula, 'bin', 'clang-tidy');
    });
  });

  return yield* Effect.filter(
    candidates,
    (candidate) => {
      return Effect.mapError(fileSystem.exists(candidate), (cause) => {
        return ClangTidyUnsearchable.make({
          message: `The lint cannot look for clang-tidy at ${candidate}: ${cause.message}`,
        });
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The last lines a process printed where a signal ended it; nothing where it did not run to its end otherwise, since
 * then it had nothing to say or its output was not read.
 */
const printedBeforeEnd = (reason: ProcessUnfinished['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessSignalled', (signalled) => {
      return outputTail(printedBy(signalled));
    }),
    Match.tag('ProcessLost', 'ProcessNotStarted', 'ProcessTimedOut', Function.constant('')),
    Match.exhaustive,
  );
};

/**
 * The version of LLVM a clang-tidy prints, none where it exits with 0 and prints none. Fails with
 * `ClangTidyNotRunnable`, keeping the reason and the last lines it printed, where it cannot be started, is lost, a
 * signal or the deadline ends it, or it exits with another code than 0 without naming its LLVM.
 */
const versionOf = Effect.fnUntraced(function* (binary: string) {
  const ran = yield* runBoundedProcess(
    ChildProcess.make(binary, ['--version'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    QUERY_DEADLINE,
  ).pipe(
    Effect.mapError(({ message, reason }) => {
      return ClangTidyNotRunnable.make({
        message: `${binary} does not run: \`--version\` ${message}.`,
        output: printedBeforeEnd(reason),
      });
    }),
  );

  const printed = printedBy(ran);
  const version = printedVersion(printed);

  if (Option.isNone(version) && ran.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ClangTidyNotRunnable.make({
      message: `${binary} does not run: \`--version\` ended with exit code ${ran.exitCode} without naming its LLVM.`,
      output: outputTail(printed),
    });
  }

  return version;
});

/**
 * Whether a version of LLVM is of the major the workspace pins.
 */
const isPinnedMajor = (version: string) => {
  return Array.headNonEmpty(String.split(version, '.')) === PINNED_MAJOR;
};

/**
 * The arguments of a run of clang-tidy: the compile database, only what it finds (`--quiet` leaves out the count of
 * warnings in headers it does not report), the fixes of the named checks alone where it fixes, and the file.
 */
const argumentsOf = ({ database, file, fixes }: TidyRequest) => {
  const fixing = Option.match(fixes, {
    onNone: Function.constant([]),
    onSome: (checks) => {
      return [`--checks=${Array.join(Array.prepend(checks, '-*'), ',')}`, '--fix'];
    },
  });

  return ['-p', database, '--quiet', ...fixing, file];
};

/**
 * What the failure of a run that started but did not finish adds where the run was applying fixes: it may have stopped
 * part way through writing the file.
 */
const partlyFixed = ({ fixes }: TidyRequest, name: string) => {
  return Option.match(fixes, {
    onNone: Function.constant(''),
    onSome: () => {
      return ` It was applying fixes, so ${name} may be partly fixed: review it with \`git diff\` before \`npm run fmt:source\` lays it out.`;
    },
  });
};

/**
 * The failure of a run over a file that did not run to an exit code, naming the file as `name`: `ClangTidyTimedOut`
 * where its deadline passed, `ClangTidyFailed` otherwise, with the last lines it printed where a signal ended it. A run
 * that applied fixes and started says that the file may be partly fixed.
 */
const unfinishedRun = (request: TidyRequest, name: string) => {
  return ({ message, reason }: ProcessUnfinished) => {
    const failed = `clang-tidy did not finish ${name}: it ${message}.`;
    const { file } = request;

    return Match.value(reason).pipe(
      Match.tag('ProcessTimedOut', ({ after }) => {
        return ClangTidyTimedOut.make({
          file,
          message: `${failed} The lint stops a translation unit after ${Duration.format(after)}.${partlyFixed(request, name)}`,
        });
      }),
      Match.tag('ProcessLost', 'ProcessSignalled', (ended) => {
        return ClangTidyFailed.make({
          file,
          message: String.concat(failed, partlyFixed(request, name)),
          output: printedBeforeEnd(ended),
        });
      }),
      Match.tag('ProcessNotStarted', () => {
        return ClangTidyFailed.make({
          file,
          message: failed,
          output: '',
        });
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The command of a run of clang-tidy: a run that applies fixes writes the sources, so once stopped it gets a writer's
 * grace to end, and an analysis that of a read.
 */
const commandOf = (binary: string, request: TidyRequest) => {
  return Option.match(request.fixes, {
    onNone: () => {
      return ChildProcess.make(binary, argumentsOf(request), {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      });
    },
    onSome: () => {
      return ChildProcess.make(binary, argumentsOf(request), {
        forceKillAfter: WRITE_GRACE,
        stdin: 'ignore',
      });
    },
  });
};

/**
 * Runs a clang-tidy over one translation unit to its end with the given spawner, within {@link TIDY_DEADLINE}. Fails
 * with `ClangTidyFailed` where it cannot be started, is lost or a signal ends it, and with `ClangTidyTimedOut` where
 * the deadline passes, each naming the file relative to its project.
 */
const runWith = (binary: string, services: Context.Context<ChildProcessSpawner.ChildProcessSpawner | Path.Path>) => {
  return Effect.fn('ClangTidy.run')(function* (request: TidyRequest) {
    const path = Context.get(services, Path.Path);
    const name = path.relative(request.root, request.file);
    const run = yield* runBoundedProcess(commandOf(binary, request), TIDY_DEADLINE).pipe(Effect.mapError(unfinishedRun(request, name)), Effect.provideContext(services));

    const tidyRun: TidyRun = {
      exitCode: run.exitCode,
      output: printedBy(run),
    };

    return tidyRun;
  });
};

/**
 * The version of LLVM of a clang-tidy, failing with `ClangTidyUnusable`, naming the install step, where it is not of
 * the major the workspace pins or names no version.
 */
const pinnedVersionOf = Effect.fnUntraced(function* (binary: string) {
  const version = yield* versionOf(binary);

  if (Option.isSome(version) && isPinnedMajor(version.value)) {
    return version.value;
  }

  const found = Option.match(version, {
    onNone: Function.constant('of an LLVM it does not name'),
    onSome: (printed) => {
      return `LLVM ${printed}`;
    },
  });

  return yield* ClangTidyUnusable.make({
    message: `${binary} is ${found}, and the lint needs LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format: ${INSTALL_STEP}.`,
  });
});

/**
 * The clang-tidy of the pinned LLVM in a Homebrew root on the machine. Fails with `ClangTidyUnusable`, naming the
 * install step, where none is installed or the one found is of another LLVM, with `ClangTidyUnsearchable` where a
 * place it may be installed in cannot be searched, and with `ClangTidyNotRunnable` where the one found does not answer
 * for its version.
 */
const locate = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const installed = yield* installedClangTidies(knownRoots);

  if (!Array.isReadonlyArrayNonEmpty(installed)) {
    return yield* ClangTidyUnusable.make({
      message: `clang-tidy of LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format, is not installed: ${INSTALL_STEP}.`,
    });
  }

  const binary = Array.headNonEmpty(installed);
  const version = yield* pinnedVersionOf(binary);
  const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, Path.Path));

  const clangTidy: FoundClangTidy = {
    run: runWith(binary, services),
    version,
  };

  return clangTidy;
});

/**
 * clang-tidy of the LLVM the workspace pins, from Homebrew ({@link ClangTidy.layerNoDeps}), or as a test fakes it.
 */
export class ClangTidy extends Context.Service<ClangTidy, ClangTidyPort>()('@microeinhundert/perihelion-stage/shared/api/clang-tidy/ClangTidy') {
  /**
   * clang-tidy as it is found, when a command looks for it, in the Homebrew root `brew --prefix` names, or else in the
   * given roots.
   */
  static readonly layerFrom = (knownRoots: readonly string[]) => {
    return Layer.effect(
      this,
      Effect.gen(function* () {
        const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

        return ClangTidy.of({
          find: Effect.provideContext(locate(knownRoots), services),
        });
      }),
    );
  };

  static readonly layerNoDeps = this.layerFrom(KNOWN_HOMEBREW_ROOTS);
}
