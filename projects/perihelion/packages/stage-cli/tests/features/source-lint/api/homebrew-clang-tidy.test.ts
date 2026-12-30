import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { printing, signalled, temporaryDirectory } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Effect } from 'effect';

import { ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';
import { linesOf, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { OLDER_VERSION, PINNED_MAJOR } from '#tests/helpers/stand-in-clang-tidy.ts';
import { brewNaming, homebrewAnswers, homebrewWithLlvm, located, PINNED_LLVM } from '#tests/helpers/stand-in-homebrew.ts';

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
 * How a failure says to install the clang-tidy of the pinned LLVM.
 */
const INSTALL = `install it with \`brew install llvm\` (\`brew install llvm@${PINNED_MAJOR}\` once Homebrew's llvm has moved past LLVM ${PINNED_MAJOR}).`;

layer(NodeServices.layer)('Homebrew’s clang-tidy', (it) => {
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
});
