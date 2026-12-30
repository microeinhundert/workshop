import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, Number, Option, pipe, Ref, String } from 'effect';

import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import type { TidyRequest, TidyRun } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';

/**
 * The major version of the LLVM the workspace pins: the pinned
 * clang-format's, read from the same package as production reads it.
 */
export const PINNED_MAJOR = Array.headNonEmpty(String.split(formatter.version, '.'));

/**
 * A version of an LLVM one major below the one the workspace pins.
 */
export const OLDER_VERSION = `${pipe(Number.parse(PINNED_MAJOR), Option.getOrThrow, Number.decrement)}.1.0`;

/**
 * How the stand-in clang-tidy answers a run: what it prints for a request (an
 * analysis, or a run that applies fixes), given whether a run has applied fixes to its
 * file already and the requests of the runs before it, and the exit code it ends with.
 */
export type TidyAnswer = (request: TidyRequest, isFixed: boolean, earlier: readonly TidyRequest[]) => TidyRun;

/**
 * A run that prints the given text and ends with 0.
 */
export const printingTidy = (output: string): TidyRun => {
  return {
    exitCode: 0,
    output,
  };
};

/**
 * A stand-in clang-tidy that answers each run as `answer` says and records every request, and the requests so far.
 */
export const scriptedClangTidy = Effect.fnUntraced(function* (answer: TidyAnswer) {
  const requests = yield* Ref.make<readonly TidyRequest[]>([]);

  /**
   * Records a run and answers it, knowing whether an earlier run applied fixes to its file, and the earlier runs.
   */
  const run = Effect.fnUntraced(function* (request: TidyRequest) {
    const before = yield* Ref.getAndUpdate(requests, Array.append(request));

    const isFixed = Array.some(before, ({ file, fixes }) => {
      return file === request.file && Option.isSome(fixes);
    });

    return answer(request, isFixed, before);
  });

  return {
    clangTidy: ClangTidy.of({
      find: Effect.succeed({
        run,
        version: formatter.version,
      }),
    }),
    requests,
  };
});

/**
 * A clang-tidy that is not installed.
 */
export const MISSING_CLANG_TIDY = ClangTidy.of({
  find: Effect.failSync(() => {
    return ClangTidyUnusable.make({
      message: 'The stand-in clang-tidy is not installed.',
    });
  }),
});
