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
 * The separator of `git diff -z`'s paths.
 */
const NUL = '\u0000';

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
        fix: 'Run release-kit in a git checkout of the repository, with git on the PATH.',
        message: `\`git ${Array.join(args, ' ')}\` could not run in ${root}: ${error.message}.`,
      });
    }),
  );
});

/**
 * Git's standard output where it exits 0, none for any other exit code (an unknown revision or path, no tag found).
 */
const gitAnswer = Effect.fn('gitAnswer')(function* (root: string, args: readonly string[]) {
  const run = yield* gitRun(root, args);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Option.none<string>();
  }

  return Option.some(run.stdout);
});

/**
 * The commit where the checked-out commit's history meets the given revision's (a pull request's base, a release tag):
 * the point its changes are counted from. Fails, naming the revision, where the checkout does not hold it, such as a
 * shallow clone.
 */
export const mergeBase = Effect.fn('mergeBase')(function* (root: string, revision: string) {
  const answer = yield* gitAnswer(root, ['merge-base', revision, 'HEAD']);

  if (Option.isNone(answer)) {
    return yield* GitCommandFailed.make({
      fix: 'Check out the full history (`actions/checkout` with `fetch-depth: 0`) and pass a commit or ref the repository has.',
      message: `The checkout has no history in common with \`${revision}\`, so release-kit cannot tell what changed since it.`,
    });
  }

  return String.trim(answer.value);
});

/**
 * The files, relative to the root, that differ between a commit and the checked-out one; a renamed file counts as both
 * its old and its new path.
 */
export const changedPaths = Effect.fn('changedPaths')(function* (root: string, commit: string) {
  const args = ['diff', '--name-only', '--no-renames', '-z', commit, 'HEAD'];
  const answer = yield* gitAnswer(root, args);

  if (Option.isNone(answer)) {
    return yield* GitCommandFailed.make({
      fix: 'Run release-kit in a git checkout of the repository.',
      message: `\`git ${Array.join(args, ' ')}\` failed in ${root}.`,
    });
  }

  return Array.filter(String.split(answer.value, NUL), String.isNonEmpty);
});

/**
 * A file's text at a revision (a commit, or `HEAD`), by its path relative to the root; none where it does not exist.
 */
export const fileAt = (root: string, revision: string, path: string) => {
  return gitAnswer(root, ['show', `${revision}:${path}`]);
};

/**
 * The newest tag reachable from the checked-out commit that matches a pattern (`*` for any text), such as a target's
 * last release tag; none where there is no such tag or no git history at all.
 */
export const nearestTag = Effect.fn('nearestTag')(function* (root: string, pattern: string) {
  const answer = yield* gitAnswer(root, ['describe', '--tags', '--abbrev=0', '--match', pattern, 'HEAD']);

  return Option.map(answer, String.trim);
});
