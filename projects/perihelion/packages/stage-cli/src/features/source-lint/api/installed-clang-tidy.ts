import { existsWhenReadable, PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Config, Effect, FileSystem, Function, Match, Option, Path, Schema, SchemaTransformation, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { HOMEBREW_INSTALL, homebrewClangTidy } from '#src/features/source-lint/api/homebrew-clang-tidy.ts';
import { PINNED_MAJOR, QUERY_DEADLINE } from '#src/features/source-lint/model/clang-tidy-search.ts';
import { ClangTidyNotRunnable, ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';
import { outputTail } from '#src/features/source-lint/model/lint-finding.ts';
import { printedBeforeEnd, printedBy } from '#src/features/source-lint/model/printed-output.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';
import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';

/**
 * The names a clang-tidy goes by in a folder of the path, the one a package of the pinned major installs first.
 */
const PATH_NAMES = [`clang-tidy-${PINNED_MAJOR}`, 'clang-tidy'];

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
 * What to run where clang-tidy is missing or of another LLVM.
 */
const installStep = Match.type<EnginePlatform['name']>().pipe(
  Match.when('Linux', Function.constant(`install it with \`uv tool install clang-tidy==${formatter.version}\`, or the package clang-tidy-${PINNED_MAJOR} of apt.llvm.org`)),
  Match.when('Mac', Function.constant(HOMEBREW_INSTALL)),
  Match.exhaustive,
);

/**
 * The folders of the path, none where it is not set.
 */
const pathFolders = Config.String('PATH').pipe(
  Config.withDefault(''),
  Config.map((folders) => {
    return Array.filter(String.split(folders, ':'), String.isNonEmpty);
  }),
  // Any text is a path, so the read of one that is set cannot fail.
  Effect.orDie,
);

/**
 * The first clang-tidy in the folders of the path, the pinned major's own name
 * looked for in all of them first. A folder that cannot be read is passed over, as a shell does.
 */
const pathClangTidy = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = yield* pathFolders;

  const candidates = Array.cartesianWith(PATH_NAMES, folders, (name, folder) => {
    return path.join(folder, name);
  });

  return yield* Effect.findFirst(candidates, (candidate) => {
    return existsWhenReadable(fileSystem.exists(candidate));
  });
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
  const { name } = yield* HostPlatform;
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
    message: `${binary} is ${found}, and the lint needs LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format: ${installStep(name)}.`,
  });
});

/**
 * The clang-tidy of the pinned LLVM on the machine, Homebrew's or else the path's: where it is and the version
 * it prints. Fails with `ClangTidyUnusable`, naming the install step, where none is installed or the one found
 * is of another LLVM, with `ClangTidyUnsearchable` where a place it may be installed in cannot be searched, and
 * with `ClangTidyNotRunnable` where the one found does not answer for its version.
 */
export const installedClangTidy = Effect.fnUntraced(function* (knownRoots: readonly string[]) {
  const { name } = yield* HostPlatform;
  const ofHomebrew = yield* homebrewClangTidy(knownRoots);
  const installed = Option.isSome(ofHomebrew) ? ofHomebrew : yield* pathClangTidy;

  if (Option.isNone(installed)) {
    return yield* ClangTidyUnusable.make({
      message: `clang-tidy of LLVM ${PINNED_MAJOR}, the LLVM of the pinned clang-format, is not installed: ${installStep(name)}.`,
    });
  }

  const binary = installed.value;
  const version = yield* pinnedVersionOf(binary);

  return {
    binary,
    version,
  };
});
