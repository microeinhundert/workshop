import { gitRead } from '@microeinhundert/git';
import { Array, Effect, Function, Option, pipe, Result, String } from 'effect';

import { logGitReadFailed } from '#src/shared/api/git-failure-log.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';

/**
 * One worktree `git worktree list --porcelain` names: its folder, and whether it is the folder of a bare repository,
 * which has no files checked out.
 */
export interface WorktreeEntry {
  readonly bare: boolean;
  readonly folder: string;
}

/**
 * The entries of `git worktree list --porcelain`, one block of lines each, the first line `worktree <folder>`.
 */
const entriesOf = (listing: string): readonly WorktreeEntry[] => {
  return Array.filterMap(String.split(listing, /\n\s*\n/u), (block) => {
    const lines = String.split(String.trim(block), '\n');

    return pipe(
      Array.findFirst(lines, String.startsWith('worktree ')),
      Option.match({
        onNone: Function.constant(Result.failVoid),
        onSome: (line) => {
          return Result.succeed({
            bare: Array.contains(lines, 'bare'),
            folder: pipe(line, String.slice('worktree '.length)),
          });
        },
      }),
    );
  });
};

/**
 * The worktrees of the repository the folder lies in, as git lists them from there: the main worktree first (a bare
 * repository's folder, marked `bare`, where it has none), then every linked one. None when git cannot list them.
 */
export const worktreeList = Effect.fnUntraced(function* (folder: string) {
  const listed = yield* gitRead(folder, ['worktree', 'list', '--porcelain'], GIT_READ_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.orElseSucceed(Option.none<string>));

  return Option.map(listed, entriesOf);
});
