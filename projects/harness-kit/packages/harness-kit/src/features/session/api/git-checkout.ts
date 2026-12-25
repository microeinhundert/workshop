import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Match, Option, Path, pipe, String } from 'effect';

/**
 * A git working copy as the session state reads it.
 */
export interface Checkout {
  /**
   * The branch its `HEAD` is on; none when `HEAD` is detached.
   */
  readonly branch: Option.Option<string>;
  /**
   * Its own git dir: the `.git` folder, or for a linked worktree the folder its `.git` file names.
   */
  readonly gitDir: string;
  /**
   * The folder that holds its `.git`.
   */
  readonly root: string;
}

/**
 * The line a linked worktree's `.git` file names its git dir with.
 */
const GITDIR_LINE = /^gitdir: ([^\r\n]+)/u;

/**
 * The line a git dir's `HEAD` names its branch with, when it is not detached: to the line feed git ends it with, since
 * a branch may hold a line separator (U+2028) or end with a no-break space, and the name without it is another branch.
 */
const BRANCH_LINE = /^ref: refs\/heads\/([^\r\n]+)/u;

/**
 * The line a linked worktree's git dir names its repository's common git dir with, in its `commondir` file.
 */
const COMMON_DIR_LINE = /^([^\r\n]+)/u;

/**
 * The text the first group of a pattern captures in the text, if it matches.
 */
const captured = (pattern: RegExp) => {
  return (text: string) => {
    return pipe(text, String.match(pattern), Option.flatMap(Array.get(1)));
  };
};

/**
 * The git dir a linked worktree's `.git` file names, resolved from the worktree's root; none when the file is missing,
 * cannot be read or names none.
 */
const linkedGitDir = Effect.fnUntraced(function* (root: string, dotGit: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(dotGit));

  return Option.flatMap(text, (read) => {
    return Option.map(captured(GITDIR_LINE)(read), (gitDir) => {
      return path.resolve(root, gitDir);
    });
  });
});

/**
 * The git dir a `.git` entry stands for: the folder itself, or the folder a `.git` file names.
 */
const gitDirOf = (root: string, dotGit: string, info: FileSystem.File.Info) => {
  return Match.value(info.type).pipe(
    Match.when('Directory', () => {
      return Effect.succeedSome(dotGit);
    }),
    Match.orElse(() => {
      return linkedGitDir(root, dotGit);
    }),
  );
};

/**
 * The branch the `HEAD` of a git dir is on; none when it is detached or cannot be read.
 */
const branchOf = Effect.fnUntraced(function* (gitDir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const head = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(gitDir, 'HEAD')));

  return Option.flatMap(head, captured(BRANCH_LINE));
});

/**
 * The working copy of a git dir, with the branch its `HEAD` is on.
 */
const checkoutOf = (root: string, gitDir: string) => {
  return Effect.map(branchOf(gitDir), (branch): Checkout => {
    return {
      branch,
      gitDir,
      root,
    };
  });
};

/**
 * The working copy whose root is the given folder, if it holds a `.git`.
 */
const checkoutAt = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dotGit = path.join(root, '.git');
  const info = yield* absentWhenUnreadable(fileSystem.stat(dotGit));

  if (Option.isNone(info)) {
    return Option.none<Checkout>();
  }

  const gitDir = yield* gitDirOf(root, dotGit, info.value);

  if (Option.isNone(gitDir)) {
    return Option.none<Checkout>();
  }

  return yield* Effect.asSome(checkoutOf(root, gitDir.value));
});

/**
 * The working copy the given absolute folder lies in, climbing to its parent until a folder holds a `.git`.
 */
const climb = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<Option.Option<Checkout>, never, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path;
  const checkout = yield* checkoutAt(folder);
  const parent = path.dirname(folder);

  if (Option.isSome(checkout) || parent === folder) {
    return checkout;
  }

  return yield* climb(parent);
});

/**
 * The git working copy the given folder lies in, found by climbing from it to the first folder that holds a `.git`
 * (a folder that does not exist yet climbs too); none outside a repository. Reads files only, never runs git, so it
 * costs a hook no process.
 */
export const findCheckout = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;

  return yield* climb(path.resolve(folder));
});

/**
 * The folder that stands in one checkout where the given folder does in its own; the folder itself where both are one.
 */
export const counterpartIn = Effect.fnUntraced(function* (checkout: Checkout, own: Checkout, folder: string) {
  const path = yield* Path.Path;

  return path.join(checkout.root, path.relative(own.root, folder));
});

/**
 * The git dir every working copy of the checkout's repository shares, where the file system puts it: the one a linked
 * worktree's `commondir` file names, else the checkout's own. Two checkouts are of one repository exactly where it is
 * the same; a submodule's is its own.
 */
export const commonGitDir = Effect.fnUntraced(function* ({ gitDir }: Checkout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(gitDir, 'commondir')));

  const named = pipe(
    text,
    Option.flatMap(captured(COMMON_DIR_LINE)),
    Option.match({
      onNone: Function.constant(gitDir),
      onSome: (folder) => {
        return path.resolve(gitDir, folder);
      },
    }),
  );

  const real = yield* absentWhenUnreadable(fileSystem.realPath(named));

  return Option.getOrElse(real, Function.constant(named));
});
