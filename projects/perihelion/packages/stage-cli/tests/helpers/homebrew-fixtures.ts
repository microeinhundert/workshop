import { printing, type ProcessAnswer, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Context, Effect, Function, Layer, Match, String } from 'effect';

import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';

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
 * Answers `brew --prefix` as `brew` says, a clang-tidy's `--version` as
 * `version` says, and any other command, a run of clang-tidy, as `tidy` says.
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
