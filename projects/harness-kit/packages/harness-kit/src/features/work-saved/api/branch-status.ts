import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { commitCount, gitFind, gitText } from '@microeinhundert/git';
import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Result, String } from 'effect';

import { unansweredCommand } from '#src/features/git/model/git-failures.ts';
import type { Checkout } from '#src/features/session/api/git-checkout.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import type { BranchStatus } from '#src/features/work-saved/model/work-saved.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';

/**
 * Whether one of the given entries of a git dir exists: an operation in progress.
 */
export const operationInProgress = Effect.fnUntraced(function* (gitDir: string, markers: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const found = yield* Effect.forEach(
    markers,
    (marker) => {
      return existsWhenReadable(fileSystem.exists(path.join(gitDir, marker)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.some(found, Predicate.isTruthy);
});

/**
 * The commit a branch points at; none when the branch no longer exists.
 */
const branchHead = (root: string, ref: string) => {
  return gitFind(root, ['rev-parse', '--verify', '--quiet', ref], GIT_READ_DEADLINE);
};

/**
 * The upstream branch of a branch, if it has one.
 */
const upstreamOf = Effect.fnUntraced(function* (root: string, ref: string) {
  const upstream = yield* gitText(root, ['for-each-ref', '--format=%(upstream)', ref], GIT_READ_DEADLINE);

  return Option.liftPredicate(upstream, String.isNonEmpty);
});

/**
 * How many commits of a branch its upstream lacks, or, with no upstream, no remote has; what went wrong where git gives
 * no count, which says nothing of what else is known of the branch.
 */
const commitsAhead = (root: string, ref: string, upstream: Option.Option<string>) => {
  const range = Option.match(upstream, {
    onNone: () => {
      return [ref, '--not', '--remotes'];
    },
    onSome: (name) => {
      return [`${name}..${ref}`];
    },
  });

  return commitCount(root, range, GIT_READ_DEADLINE).pipe(Effect.mapError(unansweredCommand), Effect.result);
};

/**
 * The changed and untracked files of a working copy, one `git status --porcelain` line each.
 */
const changedFiles = Effect.fnUntraced(function* (root: string) {
  const text = yield* gitText(root, ['status', '--porcelain', '--untracked-files=normal'], GIT_READ_DEADLINE);

  return pipe(text, String.split('\n'), Array.filter(String.isNonEmpty));
});

/**
 * What is asked of a branch beside its name: whether its unpushed commits are counted, and the git dir entries that
 * show an operation in progress, which spares it.
 */
interface StatusRead {
  readonly counted: boolean;
  readonly markers: readonly string[];
}

/**
 * What git says about a touched branch of a working copy that is found.
 */
const statusIn = Effect.fnUntraced(function* (touch: Touch, checkout: Checkout, { counted, markers }: StatusRead) {
  const ref = `refs/heads/${touch.branch}`;
  const checkedOut = Option.contains(checkout.branch, touch.branch);

  if (checkedOut && (yield* operationInProgress(checkout.gitDir, markers))) {
    return Option.none<BranchStatus>();
  }

  const head = yield* branchHead(touch.root, ref);

  if (Option.isNone(head)) {
    return Option.none<BranchStatus>();
  }

  const upstream = yield* upstreamOf(touch.root, ref);

  return Option.some<BranchStatus>({
    ahead: counted ? yield* commitsAhead(touch.root, ref, upstream) : Result.succeed(0),
    branch: touch.branch,
    changed: checkedOut ? yield* changedFiles(touch.root) : [],
    checkedOut,
    head: head.value,
    root: touch.root,
    upstream: Option.isSome(upstream),
  });
});

/**
 * What git says about a branch the session touched, read with git in its working copy; none when the working copy or
 * the branch is gone, or when the branch is checked out while one of the operations the given git dir entries show is
 * in progress. Its unpushed commits are counted only where they are asked for. Fails with `GitFailed` when git cannot
 * read the working copy; a count that git does not give is part of the status.
 */
export const branchStatus = Effect.fn('branchStatus')(function* (touch: Touch, read: StatusRead) {
  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(touch.root);

  if (Option.isNone(checkout)) {
    return Option.none<BranchStatus>();
  }

  return yield* statusIn(touch, checkout.value, read);
});
