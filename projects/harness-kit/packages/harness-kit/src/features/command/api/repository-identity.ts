import { Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * The common git dir a git dir belongs to: the folder its `commondir` file names (a linked worktree's), else itself.
 */
const commonDirOf = Effect.fnUntraced(function* (gitDir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const named = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(gitDir, 'commondir')));

  return pipe(
    named,
    Option.map(String.trim),
    Option.filter(String.isNonEmpty),
    Option.match({
      onNone: Function.constant(gitDir),
      onSome: (common) => {
        return path.resolve(gitDir, common);
      },
    }),
  );
});

/**
 * The common git dir of the repository a folder lies in, which every worktree of one repository shares; none for a
 * folder that does not exist or lies outside a repository. Reads files only, never runs git.
 */
export const commonGitDir = Effect.fn('commonGitDir')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(folder).pipe(Effect.orElseSucceed(Function.constFalse));

  if (!exists) {
    return Option.none<string>();
  }

  const checkout = yield* findCheckout(folder);

  return yield* Effect.transposeOption(
    Option.map(checkout, ({ gitDir }) => {
      return commonDirOf(gitDir);
    }),
  );
});
