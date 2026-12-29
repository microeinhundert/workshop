import type { Effect, Option } from 'effect';

import type { ClangTidyFailed, ClangTidyNotRunnable, ClangTidyTimedOut, ClangTidyUnsearchable, ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';

/**
 * A run of clang-tidy over one translation unit: the folder of the compile database it reads the unit's arguments from
 * (`-p`), the source file, the checks whose fixes it applies (none to only report what it finds), and the project the
 * file is in, relative to which a failure names it. It reads its checks from the `.clang-tidy` above the file.
 */
export interface TidyRequest {
  readonly database: string;
  readonly file: string;
  readonly fixes: Option.Option<readonly string[]>;
  readonly root: string;
}

/**
 * What a run of clang-tidy ended with: its exit code, and what it printed to standard output and standard error.
 */
export interface TidyRun {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * clang-tidy of the LLVM the workspace pins, found on the machine: its version, and a run over one
 * translation unit, which fails with `ClangTidyFailed` where clang-tidy cannot be started, is lost or a
 * signal ends it, and with `ClangTidyTimedOut` where it has not finished by its deadline; the failure
 * of a run that applied fixes and may have stopped part way says that the file may be partly fixed.
 */
export interface FoundClangTidy {
  readonly run: (request: TidyRequest) => Effect.Effect<TidyRun, ClangTidyFailed | ClangTidyTimedOut>;
  readonly version: string;
}

/**
 * Where clang-tidy comes from.
 */
export interface ClangTidyPort {
  /**
   * Looks for clang-tidy, only when a command needs it, so every other command runs without LLVM
   * installed; fails with `ClangTidyUnusable`, naming the install step, where it is missing or of
   * another LLVM, with `ClangTidyUnsearchable` where a place it may be installed in cannot be
   * searched, and with `ClangTidyNotRunnable` where the one found does not answer for its version.
   */
  readonly find: Effect.Effect<FoundClangTidy, ClangTidyNotRunnable | ClangTidyUnsearchable | ClangTidyUnusable>;
}
