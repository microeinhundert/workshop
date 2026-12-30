import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Duration, Effect, FileSystem, Function, Option, Path, Schema, SchemaTransformation, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ClangTidyNotRunnable, ClangTidyUnsearchable, ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';
import { outputTail } from '#src/features/source-lint/model/lint-finding.ts';
import { printedBeforeEnd, printedBy } from '#src/features/source-lint/model/printed-output.ts';

/**
 * The major version of the LLVM the workspace pins: the pinned clang-format's (`@wasm-fmt/clang-format`, whose version
 * is LLVM's), so the formatter and the lint parse the C++ alike and one pin moves both.
 */
const PINNED_MAJOR = Array.headNonEmpty(String.split(formatter.version, '.'));

/**
 * The Homebrew roots of the Mac, for Apple silicon and for Intel,
 * where clang-tidy is looked for when `brew` itself does not answer.
 */
export const KNOWN_HOMEBREW_ROOTS = ['/opt/homebrew', '/usr/local'];

/**
 * The formulas of Homebrew that hold clang-tidy, the pinned major's own first: `llvm`
 * is keg-only, so its clang-tidy is only in the keg's `bin` and never on the path.
 */
const LLVM_FORMULAS = [`llvm@${PINNED_MAJOR}`, 'llvm'];

/**
 * The line in which a clang-tidy prints its version of LLVM for `--version` (`Homebrew LLVM version 23.1.7`),
 * with whatever a build of its own adds after the three numbers (`23.1.7git`, `23.1.7-rc2`, `23.1.7.1`); a
 * digit right after the third number belongs to it (`23.1.70` is patch 70).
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
 * How long `brew --prefix` and `clang-tidy --version` may take
 * before they are stopped: each answers in well under a second.
 */
const QUERY_DEADLINE = Duration.seconds(30);

/**
 * What to run where clang-tidy is missing or of another LLVM.
 */
const INSTALL_STEP = `install it with \`brew install llvm\` (\`brew install llvm@${PINNED_MAJOR}\` once Homebrew's llvm has moved past LLVM ${PINNED_MAJOR})`;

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

  const candidates = Array.cartesianWith(roots, LLVM_FORMULAS, (root, formula) => {
    return path.join(root, 'opt', formula, 'bin', 'clang-tidy');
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
 * The version of LLVM of a clang-tidy, failing with `ClangTidyUnusable`, naming the
 * install step, where it is not of the major the workspace pins or names no version.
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
 * The clang-tidy of the pinned LLVM in a Homebrew root on the machine: where it is and the version it
 * prints. Fails with `ClangTidyUnusable`, naming the install step, where none is installed or the one
 * found is of another LLVM, with `ClangTidyUnsearchable` where a place it may be installed in cannot
 * be searched, and with `ClangTidyNotRunnable` where the one found does not answer for its version.
 */
export const homebrewClangTidy = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const installed = yield* installedClangTidies(knownRoots);

  if (!Array.isReadonlyArrayNonEmpty(installed)) {
    return yield* ClangTidyUnusable.make({
      message: `clang-tidy of LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format, is not installed: ${INSTALL_STEP}.`,
    });
  }

  const binary = Array.headNonEmpty(installed);
  const version = yield* pinnedVersionOf(binary);

  return {
    binary,
    version,
  };
});
