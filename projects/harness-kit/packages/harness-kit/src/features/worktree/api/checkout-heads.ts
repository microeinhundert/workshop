import { gitFind, gitRead } from '@microeinhundert/git';
import { Array, Duration, Effect, Function, Option, Path, String } from 'effect';

import { logGitReadFailed } from '#src/shared/api/git-failure-log.ts';

/**
 * Where a checkout stands against the main checkout it belongs to: the main checkout's folder and how the HEADs relate.
 */
export interface CheckoutBase {
  /**
   * Whether the checkout's HEAD is an ancestor of the main checkout's HEAD, so a fast-forward reaches it: behind, not
   * diverged. False for a checkout that is current.
   */
  readonly behind: boolean;
  /**
   * Whether the checkout's HEAD is the main checkout's HEAD or a descendant of it.
   */
  readonly current: boolean;
  readonly head: string;
  readonly mainHead: string;
  readonly mainRoot: string;
  readonly worktree: boolean;
}

/**
 * How long one git read may take; git answers from the repository's files, far sooner.
 */
const GIT_DEADLINE = Duration.seconds(5);

/**
 * The lines a git command printed, none when it exits with an error (not a repository, a HEAD that does not exist yet)
 * or cannot be run.
 */
const gitLines = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const output = yield* gitRead(root, args, GIT_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.orElseSucceed(Option.none<string>));

  return Option.map(output, String.split('\n'));
});

/**
 * The commit the HEAD of the checkout at `root` names, none when it cannot be read.
 */
const headOf = Effect.fnUntraced(function* (root: string) {
  const lines = yield* gitLines(root, ['rev-parse', 'HEAD']);

  return Option.flatMap(lines, Array.head);
});

/**
 * The git directory of the checkout at `root` and the common one of its repository, absolute; they differ exactly for a
 * linked worktree, and the folder above the common directory (`<main>/.git`) is the main checkout.
 */
export const directoriesOf = Effect.fnUntraced(function* (root: string) {
  const lines = yield* gitLines(root, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']);

  return Option.flatMap(lines, (directories) => {
    return Option.all({
      commonDirectory: Array.get(directories, 1),
      gitDirectory: Array.get(directories, 0),
    });
  });
});

/**
 * The HEAD of the main checkout at `mainRoot` for a linked worktree, the checkout's own `head` for the main checkout.
 */
const mainHeadOf = (worktree: boolean, mainRoot: string, head: string) => {
  if (worktree) {
    return headOf(mainRoot);
  }

  return Effect.succeedSome(head);
};

/**
 * The git directories of a checkout, as {@link directoriesOf} finds them.
 */
interface Directories {
  readonly commonDirectory: string;
  readonly gitDirectory: string;
}

/**
 * Whether the commit `ancestor` is an ancestor of `descendant` (or the same commit) in the repository at `root`, none
 * where git cannot tell.
 */
const isAncestor = Effect.fnUntraced(function* (root: string, ancestor: string, descendant: string) {
  const found = yield* gitFind(root, ['merge-base', '--is-ancestor', ancestor, descendant], GIT_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.option);

  return Option.map(found, Option.isSome);
});

/**
 * How the HEAD `head` of the checkout at `root` relates to the main checkout's, `mainHead`: current, behind (an
 * ancestor of it, which a fast-forward reaches) or diverged; none where git cannot tell.
 */
const relationOf = Effect.fnUntraced(function* (root: string, mainHead: string, head: string) {
  const current = yield* isAncestor(root, mainHead, head);

  if (Option.isNone(current) || current.value) {
    return Option.map(current, (isCurrent) => {
      return {
        behind: false,
        current: isCurrent,
      };
    });
  }

  const behind = yield* isAncestor(root, head, mainHead);

  return Option.some({
    behind: Option.getOrElse(behind, Function.constFalse),
    current: false,
  });
});

/**
 * The checkout at `root`, whose HEAD is `head`, against the main checkout of its repository, none when the main
 * checkout's HEAD cannot be read or git cannot tell how the two relate.
 */
const baseOf = Effect.fnUntraced(function* (root: string, { commonDirectory, gitDirectory }: Directories, head: string) {
  const path = yield* Path.Path;
  const mainRoot = path.dirname(commonDirectory);
  const worktree = gitDirectory !== commonDirectory;
  const mainHead = yield* mainHeadOf(worktree, mainRoot, head);

  if (Option.isNone(mainHead)) {
    return Option.none<CheckoutBase>();
  }

  const relation = yield* relationOf(root, mainHead.value, head);

  // Where git cannot tell how the HEADs relate, the checkout is not reported as behind.
  if (Option.isNone(relation)) {
    return Option.none<CheckoutBase>();
  }

  return Option.some<CheckoutBase>({
    ...relation.value,
    head,
    mainHead: mainHead.value,
    mainRoot,
    worktree,
  });
});

/**
 * The checkout at `root` against the main checkout it belongs to, none when `root` is no git checkout or a HEAD cannot
 * be read.
 */
export const checkoutBase = Effect.fn('checkoutBase')(function* (root: string) {
  const directories = yield* directoriesOf(root);
  const head = yield* headOf(root);

  if (Option.isNone(directories) || Option.isNone(head)) {
    return Option.none<CheckoutBase>();
  }

  return yield* baseOf(root, directories.value, head.value);
});
