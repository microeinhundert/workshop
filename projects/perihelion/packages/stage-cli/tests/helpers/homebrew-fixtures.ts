import { printing, type ProcessAnswer, type StartedProcess, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Context, Effect, Function, Layer, Match, String } from 'effect';

import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import { type EnginePlatform, MAC } from '#src/shared/model/engine-platform.ts';
import { onPlatform } from '#tests/helpers/stage-fixtures.ts';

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
    return Match.value(line).pipe(Match.when('brew --prefix', Function.constant(brew)), Match.when(String.endsWith(' --version'), Function.constant(version)), Match.orElse(Function.constant(tidy)));
  };
};

/**
 * The system and the path a clang-tidy is looked for on.
 */
interface SearchedMachine {
  readonly path: string;
  readonly platform: EnginePlatform;
}

/**
 * A Mac with nothing on its path.
 */
const BARE_MAC: SearchedMachine = {
  path: '',
  platform: MAC,
};

/**
 * The clang-tidy the adapter finds on a machine, looking in the Homebrew
 * root `brew --prefix` names, in the given roots and on the path.
 */
export const locatedOn = ({ path, platform }: SearchedMachine, roots: readonly string[]) => {
  return Effect.flatMap(Layer.build(ClangTidy.layerFrom(roots)), (context) => {
    return Context.get(context, ClangTidy).find;
  }).pipe(
    Effect.scoped,
    onPlatform(platform),
    withEnvironment({
      PATH: path,
    }),
  );
};

/**
 * The clang-tidy the adapter finds on a Mac with nothing on its path, looking
 * in the Homebrew root `brew --prefix` names and then in the given roots.
 */
export const located = (roots: readonly string[]) => {
  return locatedOn(BARE_MAC, roots);
};

/**
 * The command lines of the processes started.
 */
export const linesOf = (processes: readonly StartedProcess[]) => {
  return Array.map(processes, ({ line }) => {
    return line;
  });
};
