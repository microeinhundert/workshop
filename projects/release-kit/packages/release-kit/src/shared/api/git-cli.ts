import { ProcessSignalled, runProcess } from '@microeinhundert/effect-kit';
import { Array, Cause, Duration, Effect, Schema, String } from 'effect';
import type { PlatformError } from 'effect/PlatformError';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { gitReads } from '#src/shared/api/git-reads.ts';
import type { GitPort } from '#src/shared/api/git.ts';
import { retryTransient, TRANSIENT_TRIES } from '#src/shared/api/transient-retry.ts';
import { GitCommandFailed, GitUnavailable } from '#src/shared/model/git-failures.ts';

/**
 * How long a git command may take before it is stopped: a push of a release pull request's branch takes seconds.
 */
const GIT_TIMEOUT = Duration.minutes(5);

/**
 * How long a stopped git command has to end before it is killed.
 */
const GIT_GRACE = Duration.seconds(5);

/**
 * The author of a release pull request's commit: GitHub Actions' bot, since a job's checkout has no identity of its own.
 */
const BOT_IDENTITY = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];

/**
 * What git writes when it cannot reach the remote now, as opposed to a refusal.
 */
const UNREACHABLE = /could not resolve host|connection (?:reset|refused|timed out)|operation timed out|remote end hung up|rpc failed|http 5\d\d/iu;

/**
 * The failure of a git command that did not run to its end: one that has not ended within {@link GIT_TIMEOUT} or that
 * a signal ended (the runner out of memory, a cancelled job) needs a rerun; one that could not start needs git.
 */
const unfinished = (command: string) => {
  return (error: Cause.TimeoutError | PlatformError | ProcessSignalled) => {
    if (Cause.isTimeoutError(error)) {
      return GitCommandFailed.make({
        fix: 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.',
        message: `\`${command}\` had not ended after ${Duration.toMinutes(GIT_TIMEOUT)} minutes, so release-kit stopped it.`,
      });
    }

    if (Schema.is(ProcessSignalled)(error)) {
      return GitCommandFailed.make({
        fix: 'Rerun the job; should the runner keep ending it, give the job more memory.',
        message: `\`${command}\` was ended by ${error.signal}.`,
      });
    }

    return GitCommandFailed.make({
      fix: 'Install git on the runner, then rerun the job.',
      message: `\`${command}\` could not run: ${error.message}.`,
    });
  };
};

/**
 * Starts git with the given arguments in the job's checkout and collects what it printed; a git that does not run to
 * its end fails as {@link unfinished} says.
 */
const spawnGit = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service'], args: readonly string[], command: string) => {
  return runProcess(
    ChildProcess.make('git', args, {
      forceKillAfter: GIT_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.timeout(GIT_TIMEOUT), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.mapError(unfinished(command)));
};

/**
 * Runs git with the given arguments in the job's checkout, answering what it printed: a remote it cannot reach now is
 * transient, any other non-zero exit fails with the fix given.
 */
const runGit = Effect.fnUntraced(function* (spawner: ChildProcessSpawner.ChildProcessSpawner['Service'], args: readonly string[], fix: string) {
  const command = String.concat('git ', Array.join(args, ' '));
  const run = yield* spawnGit(spawner, args, command);

  if (run.exitCode === ChildProcessSpawner.ExitCode(0)) {
    return run.stdout;
  }

  const message = `\`${command}\` exited with ${run.exitCode}: ${String.trim(run.stderr)}`;

  if (UNREACHABLE.test(run.stderr)) {
    return yield* GitUnavailable.make({
      message,
    });
  }

  return yield* GitCommandFailed.make({
    fix,
    message,
  });
});

/**
 * Runs git, retrying a remote it cannot reach now on the bounded transient schedule; a command that reaches no remote
 * never meets that.
 */
const runGitRetried = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service'], args: readonly string[], fix: string) => {
  return runGit(spawner, args, fix).pipe(
    retryTransient(GitUnavailable),
    Effect.catchIf(Schema.is(GitUnavailable), (failure) => {
      return Effect.fail(
        GitCommandFailed.make({
          fix: 'Rerun the job once the remote answers again.',
          message: `${failure.message}; still after ${TRANSIENT_TRIES} tries.`,
        }),
      );
    }),
  );
};

/**
 * The fix of a checkout git cannot read.
 */
const CHECKOUT_FIX = 'Run release-kit in a git checkout of the repository (`actions/checkout`), then rerun the job.';

/**
 * The fix of a read of tags and history the checkout does not hold.
 */
const HISTORY_FIX = 'Check out the repository with its tags and full history (`actions/checkout` with `fetch-depth: 0`), then rerun the job.';

/**
 * git on the job's checkout, through its command line.
 */
export const gitOverCli = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']): GitPort => {
  return {
    ...gitReads(spawner),
    head: Effect.map(runGitRetried(spawner, ['rev-parse', 'HEAD'], CHECKOUT_FIX), String.trim),
    pushBranch: Effect.fn('Git.pushBranch')(function* (branch: string, message: string) {
      yield* runGitRetried(spawner, ['add', '--all'], CHECKOUT_FIX);
      yield* runGitRetried(spawner, [...BOT_IDENTITY, 'commit', '--allow-empty', '--no-verify', '--message', message], CHECKOUT_FIX);

      yield* runGitRetried(
        spawner,
        ['push', '--force', 'origin', `HEAD:refs/heads/${branch}`],
        "Let the job push: keep `actions/checkout`'s credentials (`persist-credentials`) and grant `contents: write`; a branch that changes a workflow file needs a token with the `workflows` permission.",
      );
    }),
    tagsSince: Effect.fn('Git.tagsSince')(function* (pattern: string, since: string) {
      const listed = yield* runGitRetried(spawner, ['tag', '--list', pattern, '--merged', 'HEAD', '--no-merged', `refs/tags/${since}`, '--sort=creatordate'], HISTORY_FIX);

      return Array.filter(String.split(listed, '\n'), String.isNonEmpty);
    }),
  };
};
