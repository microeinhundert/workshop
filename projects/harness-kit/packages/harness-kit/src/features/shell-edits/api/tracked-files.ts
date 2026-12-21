import { Array, Effect, Option, Path, pipe, Result, String } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';

/**
 * The files git tracks below a folder (`git ls-files`: those in its index, a file the line added with `git add`
 * included), by absolute path; an untracked or ignored file is none of them. None where git gives no answer, which is
 * logged at the debug level (`shell_edits_ls_files_failed`, with the problem).
 */
export const trackedFiles = Effect.fnUntraced(function* (folder: string) {
  const gitReads = yield* GitReads;
  const path = yield* Path.Path;

  const location = {
    folder,
    gitDir: Option.none(),
    workTree: Option.none(),
  };

  const output = yield* gitReads.read(location, ['ls-files', '-z']).pipe(
    Effect.tapError((error) => {
      return Effect.logDebug('shell_edits_ls_files_failed').pipe(
        Effect.annotateLogs({
          problem: error.message,
        }),
      );
    }),
    Effect.orElseSucceed(Option.none<string>),
  );

  return pipe(
    output,
    Option.map(String.split('\0')),
    Option.getOrElse(Array.empty<string>),
    Array.filterMap((file) => {
      if (String.isEmpty(file)) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(folder, file));
    }),
  );
});
