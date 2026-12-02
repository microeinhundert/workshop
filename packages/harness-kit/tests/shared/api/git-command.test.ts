import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gitRun, gitText } from '#src/shared/api/git-command.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';

layer(NodeServices.layer)('git command', (it) => {
  it.effect('gitText gives git’s trimmed standard output in the working copy', () => {
    return Effect.gen(function* () {
      const { first, root } = yield* clonedRepository();

      const head = yield* gitText(root, ['rev-parse', 'HEAD']);

      assert.strictEqual(head, first);
    });
  });

  it.effect('gitRun gives the exit code of a git that refuses, without failing', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();

      const run = yield* gitRun(root, ['rev-parse', '--verify', '--quiet', 'no-such-ref']);

      assert.notStrictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
    });
  });

  it.effect('gitText fails with GitFailed, naming the command and git’s message, outside a repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const failure = yield* Effect.flip(gitText(folder, ['rev-parse', 'HEAD']));

      assert.strictEqual(failure._tag, 'GitFailed');
      assert.include(failure.message, 'git rev-parse HEAD');
      assert.include(failure.message, 'not a git repository');
    });
  });

  it.effect('gitRun fails with GitFailed, naming the limit, when git outlasts the limit it is given', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();

      const failure = yield* Effect.flip(gitRun(root, ['rev-parse', 'HEAD'], Duration.zero));

      assert.strictEqual(failure._tag, 'GitFailed');
      assert.include(failure.message, 'took longer than 0');
    });
  });

  it.effect('gitText gives git’s output when it finishes within a longer limit than the usual one', () => {
    return Effect.gen(function* () {
      const { first, root } = yield* clonedRepository();

      const head = yield* gitText(root, ['rev-parse', 'HEAD'], Duration.minutes(1));

      assert.strictEqual(head, first);
    });
  });
});
