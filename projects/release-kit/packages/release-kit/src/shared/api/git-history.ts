import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * How long one git read may take.
 */
const GIT_TIMEOUT = Duration.seconds(30);

/**
 * How long a stopped git has to end before it is killed.
 */
const GIT_GRACE = Duration.seconds(1);

/**
 * The separator of `-z` output's paths.
 */
const NUL = '\u0000';

/**
 * The exit code of `git merge-base` when the two histories have no commit in common.
 */
const NO_COMMON_HISTORY = ChildProcessSpawner.ExitCode(1);

/**
 * The fix of a git read that failed in the checkout.
 */
const CHECKOUT_FIX = 'Run release-kit in a git checkout of the repository with its full history (`actions/checkout` with `fetch-depth: 0`), with git on the PATH.';

/**
 * Runs git in the repository's root and gives its exit code and output, whatever the exit code; fails, naming the
 * command, when git cannot run or takes too long.
 */
const gitRun = Effect.fn('gitRun')(function* (root: string, args: readonly string[]) {
  return yield* runProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      forceKillAfter: GIT_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(GIT_TIMEOUT),
    Effect.mapError((error) => {
      return GitCommandFailed.make({
        fix: CHECKOUT_FIX,
        message: `\`git ${Array.join(args, ' ')}\` could not run in ${root}: ${error.message}.`,
      });
    }),
  );
});

/**
 * Git's standard output, as written; fails, naming the command and what git wrote to standard error, on any exit code
 * but 0.
 */
const gitText = Effect.fn('gitText')(function* (root: string, args: readonly string[]) {
  const run = yield* gitRun(root, args);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GitCommandFailed.make({
      fix: CHECKOUT_FIX,
      message: `\`git ${Array.join(args, ' ')}\` failed in ${root} with ${run.exitCode}: ${String.trim(run.stderr)}.`,
    });
  }

  return run.stdout;
});

/**
 * The commit where the checked-out commit's history meets the given revision's (a pull request's base, a release tag):
 * the point its changes are counted from. Fails, naming the revision, where the histories share no commit or the
 * checkout does not hold the revision, such as a shallow clone.
 */
export const mergeBase = Effect.fn('mergeBase')(function* (root: string, revision: string) {
  const run = yield* gitRun(root, ['merge-base', revision, 'HEAD']);

  if (run.exitCode === NO_COMMON_HISTORY) {
    return yield* GitCommandFailed.make({
      fix: 'Pass a base whose history the checked-out commit shares, with the full history checked out (`actions/checkout` with `fetch-depth: 0`).',
      message: `The checkout has no history in common with \`${revision}\`, so release-kit cannot tell what changed since it.`,
    });
  }

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GitCommandFailed.make({
      fix: 'Check out the full history (`actions/checkout` with `fetch-depth: 0`) and pass a commit or ref the repository has.',
      message: `release-kit cannot tell what changed since \`${revision}\`: \`git merge-base\` failed in ${root} with ${run.exitCode}: ${String.trim(run.stderr)}.`,
    });
  }

  return String.trim(run.stdout);
});

/**
 * The files, relative to the root, that differ between a commit and the checked-out one; a renamed file counts as both
 * its old and its new path.
 */
export const changedPaths = Effect.fn('changedPaths')(function* (root: string, commit: string) {
  const text = yield* gitText(root, ['diff', '--name-only', '--no-renames', '-z', commit, 'HEAD']);

  return Array.filter(String.split(text, NUL), String.isNonEmpty);
});

/**
 * A file's text at a revision (a commit, or `HEAD`), by its path relative to the root, as written; none where the
 * revision does not hold it. A revision the checkout does not have, or any other failed read, fails rather than reading
 * as absent.
 */
export const fileAt = Effect.fn('fileAt')(function* (root: string, revision: string, path: string) {
  const listed = yield* gitText(root, ['ls-tree', '--name-only', '-z', revision, '--', path]);

  if (!String.isNonEmpty(listed)) {
    return Option.none<string>();
  }

  const text = yield* gitText(root, ['cat-file', 'blob', `${revision}:${path}`]);

  return Option.some(text);
});

/**
 * The newest tag reachable from the checked-out commit that matches a pattern (`*` for any text), such as a target's
 * last release tag; none where there is no such tag. Fails outside a checkout with a commit.
 */
export const nearestTag = Effect.fn('nearestTag')(function* (root: string, pattern: string) {
  const run = yield* gitRun(root, ['describe', '--tags', '--abbrev=0', '--match', pattern, 'HEAD']);

  if (run.exitCode === ChildProcessSpawner.ExitCode(0)) {
    return Option.some(String.trim(run.stdout));
  }

  // `git describe` fails alike for no matching tag and for no checkout: only a checkout with a commit means no tag.
  yield* gitText(root, ['rev-parse', '--verify', '--quiet', 'HEAD']);

  return Option.none<string>();
});
