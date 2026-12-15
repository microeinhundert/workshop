import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Option, pipe, String } from 'effect';

import { HeldLockToken, LOCK_TOKEN_VARIABLE } from '#src/shared/lib/build-lock-owner.ts';
import { type BuildCommand, runBuild } from '#src/shared/lib/run-build.ts';
import { STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * The advice every failure of the build ends with.
 */
const ADVICE = 'set BUNDLE_FRESHNESS_TEST_NO_BUILD=true to run the suites that do not need the bundle (the bundled-bin tests then stop on it).';

/**
 * The message of a build that runs the given shell script in a package of its own, with the given output mode (the
 * default where it names none), and fails.
 */
const failureOf = Effect.fn('failureOf')(function* (script: string, mode: Pick<BuildCommand, 'output'>) {
  const root = yield* temporaryDirectory();

  const failure = yield* Effect.flip(
    runBuild(root, STAGED_CONFIG, {
      ...mode,
      args: ['-c', script],
      command: 'sh',
    }),
  );

  return failure.message;
});

layer(NodeServices.layer)('A build of a package', (it) => {
  it.effect('names what the build wrote to standard error when it fails with its output captured', () => {
    return Effect.gen(function* () {
      const message = yield* failureOf('echo out; echo err >&2; exit 3', {
        output: 'capture',
      });

      assert.strictEqual(message, `the build exited 3 and wrote: err; ${ADVICE}`);
    });
  });

  it.effect('names what the build wrote to standard output when it fails with its output captured and wrote no error', () => {
    return Effect.gen(function* () {
      const message = yield* failureOf('echo out; exit 2', {
        output: 'capture',
      });

      assert.strictEqual(message, `the build exited 2 and wrote: out; ${ADVICE}`);
    });
  });

  it.effect('points at the output above when it fails with its output written as it comes', () => {
    return Effect.gen(function* () {
      const message = yield* failureOf('exit 4', {});

      assert.strictEqual(message, `the build exited 4; its output is above; ${ADVICE}`);
    });
  });

  it.effect('says that the build could not run when its command is missing', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const failure = yield* Effect.flip(
        runBuild(root, STAGED_CONFIG, {
          args: [],
          command: '/nonexistent/build',
          output: 'capture',
        }),
      );

      assert.isTrue(pipe(failure.message, String.startsWith('the build could not run: ')));
      assert.isTrue(pipe(failure.message, String.endsWith(ADVICE)));
    });
  });

  it.effect('passes the token of the build lock it holds on to the build', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const ended = yield* runBuild(root, STAGED_CONFIG, {
        args: ['-c', `printf %s "$${LOCK_TOKEN_VARIABLE}"`],
        command: 'sh',
        output: 'capture',
      }).pipe(Effect.provideService(HeldLockToken, Option.some('held-token')));

      assert.strictEqual(ended.stdout, 'held-token');
    });
  });
});
