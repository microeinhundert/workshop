import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printing, type ProcessAnswer, signalled, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Context, Effect, Function, Layer, Match, Option, String } from 'effect';
import { CliError } from 'effect/cli';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * What Homebrew's clang-tidy of LLVM 23.1.7, the version of the pinned clang-format, prints for `--version`.
 */
const LLVM_23 = 'Homebrew LLVM version 23.1.7\n  Optimized build.\n';

/**
 * What a clang-tidy of LLVM 23.1.7 built by LLVM itself prints for `--version`: the version below a heading.
 */
const LLVM_23_UPSTREAM = 'LLVM (http://llvm.org/):\n  LLVM version 23.1.7\n  Optimized build.\n';

/**
 * What a clang-tidy of an older LLVM prints for `--version`.
 */
const LLVM_22 = 'Homebrew LLVM version 22.1.0\n  Optimized build.\n';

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
 * The source file the runs analyse.
 */
const CUES = '/stage/Source/Perihelion/Private/Score/Cues.cpp';

/**
 * The folder of the compile database the runs read.
 */
const DATABASE = '/stage/Intermediate/Lint/Analysis';

/**
 * Runs the clang-tidy found in a Homebrew root once, as the request says, its own run answering as `tidy` says: what
 * the run answered, and the command line it started last.
 */
const ranOnce = Effect.fnUntraced(function* (fixes: Option.Option<readonly string[]>, tidy: ProcessAnswer) {
  const root = yield* homebrewWithLlvm;

  const ran = Effect.flatMap(located([]), (clangTidy) => {
    return clangTidy.run({
      database: DATABASE,
      file: CUES,
      fixes,
    });
  });

  const { processes, result } = yield* withScriptedProcesses(ran, homebrewAnswers(brewNaming(root), LLVM_23, tidy));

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
      const { processes, result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), LLVM_23));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, '23.1.7');
      assert.deepStrictEqual(linesOf(processes), ['brew --prefix', `${root}/opt/llvm/bin/clang-tidy --version`]);
    });
  });

  it.effect("reads the version from the line that names it, below the heading of LLVM's own build", () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), LLVM_23_UPSTREAM));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, '23.1.7');
    });
  });

  it.effect('looks in the known Homebrew roots where brew itself does not run', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located(['/nowhere/homebrew', root]), homebrewAnswers(signalled('SIGKILL'), LLVM_23));
      const clangTidy = yield* Effect.fromResult(result);

      assert.strictEqual(clangTidy.version, '23.1.7');
    });
  });

  it.effect('fails with ClangTidyUnusable, naming `brew install llvm` and the pinned version, where no Homebrew root holds LLVM', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithoutLlvm;
      const { result } = yield* withScriptedProcesses(located([root]), homebrewAnswers(brewNaming(root), LLVM_23));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyUnusable');
      assert.include(failure[CliError.userMessage], '`brew install llvm`');
      assert.include(failure[CliError.userMessage], 'LLVM 23');
    });
  });

  it.effect('fails with ClangTidyUnusable, naming the version found and the version pinned, where the LLVM differs from the pinned clang-format', () => {
    return Effect.gen(function* () {
      const root = yield* homebrewWithLlvm;
      const { result } = yield* withScriptedProcesses(located([]), homebrewAnswers(brewNaming(root), LLVM_22));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyUnusable');
      assert.include(failure[CliError.userMessage], '22.1.0');
      assert.include(failure[CliError.userMessage], 'LLVM 23');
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

  it.effect('applies the fixes of the named checks alone', () => {
    return Effect.gen(function* () {
      const { lastLine, tidy } = yield* ranOnce(Option.some(['modernize-use-nullptr', 'modernize-use-override']), printing(''));

      assert.strictEqual(lastLine, `${tidy} -p ${DATABASE} --quiet --checks=-*,modernize-use-nullptr,modernize-use-override --fix ${CUES}`);
    });
  });

  it.effect('fails with ClangTidyFailed, naming the file, where a signal ends clang-tidy', () => {
    return Effect.gen(function* () {
      const { result } = yield* ranOnce(Option.none(), signalled('SIGKILL'));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyFailed');
      assert.include(failure.message, CUES);
    });
  });
});
