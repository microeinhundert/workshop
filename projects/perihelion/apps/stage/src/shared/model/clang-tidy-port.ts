import type { Effect, Option, PlatformError } from 'effect';

import type { ClangTidyFailed, ClangTidyUnusable } from '#src/shared/model/stage-failures.ts';

/**
 * A run of clang-tidy over one translation unit: the folder of the compile database it reads the unit's arguments from
 * (`-p`), the source file, and the checks whose fixes it applies, none to only report what it finds. It reads its
 * checks from the `.clang-tidy` above the file.
 */
export interface TidyRequest {
  readonly database: string;
  readonly file: string;
  readonly fixes: Option.Option<readonly string[]>;
}

/**
 * What a run of clang-tidy ended with: its exit code, and what it printed to standard output and standard error.
 */
export interface TidyRun {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * clang-tidy of the LLVM the workspace pins, found on the machine: its version, and a run over one translation unit,
 * which fails with `ClangTidyFailed` where clang-tidy cannot be started or a signal ends it.
 */
export interface FoundClangTidy {
  readonly run: (request: TidyRequest) => Effect.Effect<TidyRun, ClangTidyFailed>;
  readonly version: string;
}

/**
 * Where clang-tidy comes from.
 */
export interface ClangTidyPort {
  /**
   * Looks for clang-tidy, only when a command needs it, so every other command runs without LLVM installed; fails with
   * `ClangTidyUnusable`, naming the install step, where it is missing or of another LLVM.
   */
  readonly find: Effect.Effect<FoundClangTidy, ClangTidyUnusable | PlatformError.PlatformError>;
}
