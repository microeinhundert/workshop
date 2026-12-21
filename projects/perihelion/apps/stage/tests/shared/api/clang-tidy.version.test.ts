import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { failingFileSystem, printing, signalled } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, FileSystem, String } from 'effect';

import { ClangTidyNotRunnable, ClangTidyUnsearchable } from '#src/shared/model/lint-failures.ts';
import { brewNaming, homebrewAnswers, homebrewWithLlvm, located, PINNED_LLVM, unstartableWhere } from '#tests/helpers/homebrew-fixtures.ts';
import { PINNED_MAJOR } from '#tests/helpers/lint-fixtures.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * What the dynamic loader prints where a clang-tidy cannot load a library it links: it exits before it names its LLVM.
 */
const MISSING_LIBRARY = 'dyld[4242]: Library not loaded: @rpath/libLLVM.dylib\n  Reason: no LC_RPATH found\n';

/**
 * What a clang-tidy prints for `--version` before a signal ends it.
 */
const PARTLY_PRINTED = 'LLVM (http://llvm.org/):\n  Stack dump:\n  #0 llvm::sys::PrintStackTrace\n';

/**
 * Finds the clang-tidy of a Homebrew root whose `--version` answers with the given text: how it ended.
 */
const foundAnswering = Effect.fnUntraced(function* (version: string) {
  const root = yield* homebrewWithLlvm;
  const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), printing(version)));

  return result;
});

layer(NodeServices.layer)('clang-tidy version', (it) => {
  it.effect('reads the three numbers of the version from the line that names it, a digit right after the third as part of it, whatever else follows them and whatever heading is above it', () => {
    return Effect.gen(function* () {
      const versions = yield* Effect.forEach(
        ['', 'git', '-rc2', '0', '.1'],
        (suffix) => {
          return Effect.flatMap(foundAnswering(`LLVM (http://llvm.org/):\n  LLVM version ${formatter.version}${suffix}\n  Optimized build.\n`), Effect.fromResult);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(versions, ({ version }) => {
          return version;
        }),
        [formatter.version, formatter.version, formatter.version, `${formatter.version}0`, formatter.version],
      );
    });
  });

  it.effect("fails with ClangTidyNotRunnable, keeping the platform's reason, where clang-tidy cannot be started for its version", () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]).pipe(unstartableWhere(String.endsWith('clang-tidy --version'))), homebrewAnswers(brewNaming(root), printing(PINNED_LLVM)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyNotRunnable.make({
          message: `${root}/opt/llvm/bin/clang-tidy does not run: \`--version\` could not be run: NotFound: ChildProcess.spawn.`,
          output: '',
        }),
      );
    });
  });

  it.effect('fails with ClangTidyNotRunnable, naming the signal and quoting what it printed, where a signal ends `--version`', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;

      const { result } = yield* withScriptedProcesses(
        located([]),
        homebrewAnswers(brewNaming(root), {
          ...signalled('SIGSEGV'),
          stderr: PARTLY_PRINTED,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyNotRunnable.make({
          message: `${root}/opt/llvm/bin/clang-tidy does not run: \`--version\` was ended by SIGSEGV.`,
          output: 'LLVM (http://llvm.org/):\n  Stack dump:\n  #0 llvm::sys::PrintStackTrace',
        }),
      );
    });
  });

  it.effect('fails with ClangTidyNotRunnable, naming the exit code and quoting what it printed, where `--version` exits with another code than 0 and names no LLVM', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;

      const { result } = yield* withScriptedProcesses(
        located([]),
        homebrewAnswers(brewNaming(root), {
          exitCode: 134,
          stderr: MISSING_LIBRARY,
          stdout: '',
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyNotRunnable.make({
          message: `${root}/opt/llvm/bin/clang-tidy does not run: \`--version\` ended with exit code 134 without naming its LLVM.`,
          output: 'dyld[4242]: Library not loaded: @rpath/libLLVM.dylib\n  Reason: no LC_RPATH found',
        }),
      );
    });
  });

  it.effect('fails with ClangTidyUnsearchable, naming the place and why, where a Homebrew root cannot be searched for clang-tidy', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(located(['/opt/homebrew']).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('exists', 'PermissionDenied'))), homebrewAnswers(brewNaming('/opt/homebrew'), printing(PINNED_LLVM)));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyUnsearchable.make({
          message: `The lint cannot look for clang-tidy at /opt/homebrew/opt/llvm@${PINNED_MAJOR}/bin/clang-tidy: PermissionDenied: FileSystem.exists`,
        }),
      );
    });
  });
});
