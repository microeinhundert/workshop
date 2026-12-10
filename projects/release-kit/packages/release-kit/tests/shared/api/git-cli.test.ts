import { assert, describe, it } from '@effect/vitest';
import { assertExitSuccess, assertSome } from '@effect/vitest/utils';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Array, Effect, Exit, Function, Option, pipe, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Git } from '#src/shared/api/git.ts';
import type { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { secondsFromFirst, TRANSIENT_TRY_SECONDS, withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';

/**
 * Runs an operation of the git service in the context.
 */
const withGit = Effect.fnUntraced(function* <Value>(operation: (git: (typeof Git)['Service']) => Effect.Effect<Value, GitCommandFailed>) {
  const git = yield* Git;

  return yield* operation(git);
});

/**
 * Runs an operation of the live Git service over a scripted spawner, and returns its exit with the command lines run.
 */
const overScriptedGit = Effect.fn('overScriptedGit')(function* <Value>(answer: (line: string) => ProcessAnswer, operation: (git: (typeof Git)['Service']) => Effect.Effect<Value, GitCommandFailed>) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const exit = yield* withRetriesElapsed(withGit(operation).pipe(Effect.provideServiceEffect(Git, Git.make), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)), Effect.exit));
  const processes = yield* Ref.get(started);

  const lines = Array.map(processes, (process) => {
    return process.line;
  });

  return {
    exit,
    lines,
    processes,
  };
});

/**
 * The failure of a read of the commit checked out whose `git` ends as the answer says.
 */
const headFailure = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const run = yield* overScriptedGit(Function.constant(answer), (git) => {
    return git.head;
  });

  return yield* run.exit.pipe(Exit.findErrorOption, Effect.fromOption);
});

/**
 * Answers a push with a failure that prints the given text, and every other command with success.
 */
const pushFailing = (stderr: string) => {
  return (line: string) => {
    if (pipe(line, String.startsWith('git push'))) {
      return failing(stderr);
    }

    return printing('');
  };
};

/**
 * Pushes the release pull request's branch.
 */
const pushRelease = (git: (typeof Git)['Service']) => {
  return git.pushBranch('release-kit/widgets', 'Release widgets');
};

describe('Git over its command line', () => {
  it.effect('reads the commit checked out', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(printing('c0ffee0000000000000000000000000000000001\n')), (git) => {
        return git.head;
      });

      assertExitSuccess(run.exit, 'c0ffee0000000000000000000000000000000001');
      assert.deepStrictEqual(run.lines, ['git rev-parse HEAD']);
    });
  });

  it.effect('lists the matching tags the checkout reaches and a given tag does not, oldest first', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(printing('widgets@1.3.0\nwidgets@1.3.1\n')), (git) => {
        return git.tagsSince('widgets@*', 'gadgets@2.0.0');
      });

      assertExitSuccess(run.exit, ['widgets@1.3.0', 'widgets@1.3.1']);
      assert.deepStrictEqual(run.lines, ['git tag --list widgets@* --merged HEAD --no-merged refs/tags/gadgets@2.0.0 --sort=creatordate']);
    });
  });

  it.effect('fails a tag listing since a tag the checkout lacks, naming the fetch of tags', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(failing('error: malformed object name refs/tags/gadgets@2.0.0\n')), (git) => {
        return git.tagsSince('widgets@*', 'gadgets@2.0.0');
      });

      const failure = Exit.findErrorOption(run.exit);

      assertSome(
        Option.map(failure, (found) => {
          return found.fix;
        }),
        'Check out the repository with its tags and full history (`actions/checkout` with `fetch-depth: 0`), then rerun the job.',
      );
    });
  });

  it.effect('commits the working tree as the bot and force-pushes it as the branch', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(printing('')), pushRelease);

      assertExitSuccess(run.exit, undefined);
      assert.deepStrictEqual(run.lines, [
        'git add --all',
        'git -c user.name=github-actions[bot] -c user.email=41898282+github-actions[bot]@users.noreply.github.com commit --allow-empty --no-verify --message Release widgets',
        'git push --force origin HEAD:refs/heads/release-kit/widgets',
      ]);
    });
  });

  it.effect('retries a push whose remote cannot be reached, then gives up after five tries naming the rerun', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(pushFailing('fatal: unable to access: Could not resolve host: github.com\n'), pushRelease);

      const pushes = Array.filter(run.processes, (process) => {
        return pipe(process.line, String.startsWith('git push'));
      });

      assert.deepStrictEqual(
        secondsFromFirst(
          Array.map(pushes, (process) => {
            return process.at;
          }),
        ),
        TRANSIENT_TRY_SECONDS,
      );
      assertSome(
        Option.map(Exit.findErrorOption(run.exit), (failure) => {
          return failure.fix;
        }),
        'Rerun the job once the remote answers again.',
      );
    });
  });

  it.effect('fails a git command a signal ended, naming the signal rather than an install', () => {
    return Effect.gen(function* () {
      const failure = yield* headFailure(signalled('SIGKILL'));

      assert.include(failure.message, 'SIGKILL');
      assert.notInclude(failure.fix, 'Install');
    });
  });

  it.effect('stops a git command that has not ended after five minutes, naming the rerun rather than an install', () => {
    return Effect.gen(function* () {
      const failure = yield* headFailure(HANGING);

      assert.include(failure.message, 'had not ended after');
      assert.include(failure.fix, 'Rerun the job');
    });
  });

  it.effect('fails a history read a signal ended, naming the signal rather than the checkout', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(signalled('SIGKILL')), (git) => {
        return git.mergeBase('/checkout', 'main');
      });

      const failure = yield* run.exit.pipe(Exit.findErrorOption, Effect.fromOption);

      assert.include(failure.message, 'SIGKILL');
      assert.include(failure.fix, 'Rerun the job');
    });
  });

  it.effect('stops a history read that has not ended after 30 seconds, naming the rerun rather than the checkout', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(Function.constant(HANGING), (git) => {
        return git.mergeBase('/checkout', 'main');
      });

      const failure = yield* run.exit.pipe(Exit.findErrorOption, Effect.fromOption);

      assert.include(failure.message, 'had not ended after 30 seconds');
      assert.include(failure.fix, 'Rerun the job');
    });
  });

  it.effect('fails a refused push at once, naming the permission and the workflow-file caveat', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedGit(pushFailing('remote: Permission to acme/widgets.git denied to github-actions[bot].\n'), pushRelease);

      const fix = Option.map(Exit.findErrorOption(run.exit), (failure) => {
        return failure.fix;
      });

      assert.strictEqual(run.lines.length, 3);
      assert.isTrue(Option.exists(fix, String.includes('`contents: write`')));
      assert.isTrue(Option.exists(fix, String.includes('`workflows` permission')));
    });
  });
});
