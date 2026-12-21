import { printing, type ProcessAnswer, standInSpawner, type StartedProcess, temporaryDirectory, unobservedExit, unspawnableSpawner } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Context, Effect, Function, Layer, Match, PlatformError, type Predicate, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';

/**
 * What Homebrew's clang-tidy of the pinned LLVM, the version of the pinned clang-format, prints for `--version`.
 */
export const PINNED_LLVM = `Homebrew LLVM version ${formatter.version}\n  Optimized build.\n`;

/**
 * A Homebrew root with LLVM installed (keg-only, so its clang-tidy is only in the keg's `bin`).
 */
export const homebrewWithLlvm = temporaryDirectory({
  'opt/llvm/bin/clang-tidy': '',
});

/**
 * `brew --prefix` naming a Homebrew root.
 */
export const brewNaming = (root: string) => {
  return printing(`${root}\n`);
};

/**
 * Answers `brew --prefix` as `brew` says, a clang-tidy's `--version` as `version` says, and any other command, a run of
 * clang-tidy, as `tidy` says.
 */
export const homebrewAnswers = (brew: ProcessAnswer, version: ProcessAnswer, tidy: ProcessAnswer = printing('')) => {
  return (line: string): ProcessAnswer => {
    return Match.value(line).pipe(Match.when('brew --prefix', Function.constant(brew)), Match.when(String.endsWith('clang-tidy --version'), Function.constant(version)), Match.orElse(Function.constant(tidy)));
  };
};

/**
 * The clang-tidy the adapter finds, looking in the Homebrew root `brew --prefix` names and then in the given roots.
 */
export const located = Effect.fnUntraced(function* (roots: readonly string[]) {
  const clangTidy = yield* Effect.map(Layer.build(ClangTidy.layerFrom(roots)), Context.get(ClangTidy));

  return yield* clangTidy.find;
}, Effect.scoped);

/**
 * The command lines of the processes started.
 */
export const linesOf = (processes: readonly StartedProcess[]) => {
  return Array.map(processes, ({ line }) => {
    return line;
  });
};

/**
 * The command line of a command, its program and arguments joined with spaces; empty for a pipeline.
 */
export const lineOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return '';
  }

  return Array.join(Array.map([command.command, ...command.args], globalThis.String), ' ');
};

/**
 * Runs an effect with its spawner wrapped so that a command whose line passes `isReplaced` is spawned by `replacement`
 * instead; for an effect run under `withScriptedProcesses`.
 */
const spawnedByWhere = (isReplaced: Predicate.Predicate<string>, replacement: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make((command) => {
      if (isReplaced(lineOf(command))) {
        return replacement.spawn(command);
      }

      return spawner.spawn(command);
    });
  });
};

/**
 * Runs an effect with its spawner wrapped so that a command whose line passes `isUnstartable` cannot be started, as
 * Node's spawn fails for a program that is not there; for an effect run under `withScriptedProcesses`.
 */
export const unstartableWhere = (isUnstartable: Predicate.Predicate<string>) => {
  return spawnedByWhere(isUnstartable, unspawnableSpawner);
};

/**
 * Runs an effect with its spawner wrapped so that a command whose line passes `isLost` starts, but its end cannot be
 * observed, as where the platform loses the child; for an effect run under `withScriptedProcesses`.
 */
export const lostWhere = (isLost: Predicate.Predicate<string>) => {
  return spawnedByWhere(
    isLost,
    standInSpawner(
      unobservedExit(
        PlatformError.systemError({
          _tag: 'Unknown',
          description: 'the child was lost',
          method: 'exitCode',
          module: 'ChildProcess',
        }),
      ),
    ),
  );
};
