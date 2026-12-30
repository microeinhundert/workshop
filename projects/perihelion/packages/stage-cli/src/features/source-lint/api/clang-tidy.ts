import { PROCESS_GRACE, type ProcessUnfinished, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, FileSystem, Function, Layer, Match, Option, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { KNOWN_HOMEBREW_ROOTS } from '#src/features/source-lint/api/homebrew-clang-tidy.ts';
import { installedClangTidy } from '#src/features/source-lint/api/installed-clang-tidy.ts';
import type { ClangTidyPort, FoundClangTidy, TidyRequest, TidyRun } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyFailed, ClangTidyTimedOut } from '#src/features/source-lint/model/lint-failures.ts';
import { printedBeforeEnd, printedBy } from '#src/features/source-lint/model/printed-output.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';

/**
 * How long a run of clang-tidy over one translation unit may take before it is stopped: the stage's heaviest unit, with
 * the engine's headers and the static analyzer, takes about a minute on the M2 Max, eight at a time.
 */
const TIDY_DEADLINE = Duration.minutes(10);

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
 * What the failure of a run that started but did not finish adds where the run
 * was applying fixes: it may have stopped part way through writing the file.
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
 * The command of a run of clang-tidy: a run that applies fixes writes the sources,
 * so once stopped it gets a writer's grace to end, and an analysis that of a read.
 */
const commandOf = (binary: string, request: TidyRequest) => {
  return ChildProcess.make(binary, argumentsOf(request), {
    forceKillAfter: Option.isSome(request.fixes) ? WRITE_GRACE : PROCESS_GRACE,
    stdin: 'ignore',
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
 * The clang-tidy {@link installedClangTidy} finds, ready to run; fails as it does.
 */
const locate = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const { binary, version } = yield* installedClangTidy(knownRoots);
  const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, Path.Path));

  const clangTidy: FoundClangTidy = {
    run: runWith(binary, services),
    version,
  };

  return clangTidy;
});

/**
 * clang-tidy of the LLVM the workspace pins, as installed ({@link ClangTidy.layerNoDeps}), or as a test fakes it.
 */
export class ClangTidy extends Context.Service<ClangTidy, ClangTidyPort>()('@microeinhundert/perihelion-stage-cli/features/source-lint/api/clang-tidy/ClangTidy') {
  /**
   * clang-tidy as it is found, when a command looks for it, in the Homebrew
   * root `brew --prefix` names, in the given roots, or else on the path.
   */
  static readonly layerFrom = (knownRoots: readonly string[]) => {
    return Layer.effect(
      this,
      Effect.gen(function* () {
        const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | HostPlatform | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, HostPlatform, Path.Path));

        return ClangTidy.of({
          find: Effect.provideContext(locate(knownRoots), services),
        });
      }),
    );
  };

  static readonly layerNoDeps = this.layerFrom(KNOWN_HOMEBREW_ROOTS);
}
