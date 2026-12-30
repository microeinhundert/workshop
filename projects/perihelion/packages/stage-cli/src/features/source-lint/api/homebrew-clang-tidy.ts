import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { PINNED_MAJOR, QUERY_DEADLINE } from '#src/features/source-lint/model/clang-tidy-search.ts';
import { ClangTidyUnsearchable } from '#src/features/source-lint/model/lint-failures.ts';

/**
 * The Homebrew roots of a Mac, for Apple silicon and for Intel, and of
 * Linux, where clang-tidy is looked for when `brew` itself does not answer.
 */
export const KNOWN_HOMEBREW_ROOTS = ['/opt/homebrew', '/usr/local', '/home/linuxbrew/.linuxbrew'];

/**
 * The formulas of Homebrew that hold clang-tidy, the pinned major's own first: `llvm`
 * is keg-only, so its clang-tidy is only in the keg's `bin` and never on the path.
 */
const LLVM_FORMULAS = [`llvm@${PINNED_MAJOR}`, 'llvm'];

/**
 * How a failure says to install the clang-tidy of the pinned LLVM with Homebrew.
 */
export const HOMEBREW_INSTALL = `install it with \`brew install llvm\` (\`brew install llvm@${PINNED_MAJOR}\` once Homebrew's llvm has moved past LLVM ${PINNED_MAJOR})`;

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
 * The first clang-tidy of Homebrew, in the root `brew` names and then in the given
 * roots, each with the formulas of {@link LLVM_FORMULAS}; none where there is none.
 */
export const homebrewClangTidy = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const named = yield* brewRoot;
  const roots = Array.dedupe(Array.prependAll(knownRoots, Option.toArray(named)));

  const candidates = Array.cartesianWith(roots, LLVM_FORMULAS, (root, formula) => {
    return path.join(root, 'opt', formula, 'bin', 'clang-tidy');
  });

  return yield* Effect.findFirst(candidates, (candidate) => {
    return Effect.mapError(fileSystem.exists(candidate), (cause) => {
      return ClangTidyUnsearchable.make({
        message: `The lint cannot look for clang-tidy at ${candidate}: ${cause.message}`,
      });
    });
  });
});
