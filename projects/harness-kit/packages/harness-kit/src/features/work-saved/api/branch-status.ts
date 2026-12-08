import { Array, Effect, FileSystem, Function, Number, Option, Path, pipe, Predicate, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { Checkout } from '#src/features/session/api/git-checkout.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import type { BranchStatus } from '#src/features/work-saved/model/work-saved.ts';
import { gitRun, gitText } from '#src/shared/api/git-command.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { GitFailed } from '#src/shared/model/git-failures.ts';

/**
 * The exit code of `git rev-parse --verify --quiet` for a ref that does not exist.
 */
const NO_SUCH_REF = ChildProcessSpawner.ExitCode(1);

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
const branchHead = Effect.fnUntraced(function* (root: string, ref: string) {
  const args = ['rev-parse', '--verify', '--quiet', ref];
  const run = yield* gitRun(root, args);

  if (run.exitCode === NO_SUCH_REF) {
    return Option.none<string>();
  }

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GitFailed.make({
      message: `git ${Array.join(args, ' ')} in ${root}: exit ${run.exitCode}: ${String.trim(run.stderr)}`,
    });
  }

  return Option.some(String.trim(run.stdout));
});

/**
 * The upstream branch of a branch, if it has one.
 */
const upstreamOf = Effect.fnUntraced(function* (root: string, ref: string) {
  const upstream = yield* gitText(root, ['for-each-ref', '--format=%(upstream)', ref]);

  return Option.liftPredicate(upstream, String.isNonEmpty);
});

/**
 * The commits of a branch that its upstream lacks, or, with no upstream, that no remote has.
 */
const commitsAhead = Effect.fnUntraced(function* (root: string, ref: string, upstream: Option.Option<string>) {
  const range = Option.match(upstream, {
    onNone: () => {
      return [ref, '--not', '--remotes'];
    },
    onSome: (name) => {
      return [`${name}..${ref}`];
    },
  });

  const count = yield* gitText(root, ['rev-list', '--count', ...range]);

  return Option.getOrElse(Number.parse(count), Function.constant(0));
});

/**
 * The changed and untracked files of a working copy, one `git status --porcelain` line each.
 */
const changedFiles = Effect.fnUntraced(function* (root: string) {
  const text = yield* gitText(root, ['status', '--porcelain', '--untracked-files=normal']);

  return pipe(text, String.split('\n'), Array.filter(String.isNonEmpty));
});

/**
 * What git says about a touched branch of a working copy that is found.
 */
const statusIn = Effect.fnUntraced(function* (touch: Touch, checkout: Checkout, markers: readonly string[]) {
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
    ahead: yield* commitsAhead(touch.root, ref, upstream),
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
 * in progress. Fails with `GitFailed` when git cannot read the working copy.
 */
export const branchStatus = Effect.fn('branchStatus')(function* (touch: Touch, markers: readonly string[]) {
  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(touch.root);

  if (Option.isNone(checkout)) {
    return Option.none<BranchStatus>();
  }

  return yield* statusIn(touch, checkout.value, markers);
});
