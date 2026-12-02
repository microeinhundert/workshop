import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { INDEX_FILE } from '#src/features/codegraph/model/codegraph-build.ts';
import { SESSION_START_DEADLINE } from '#src/features/session/model/session-start-deadline.ts';
import { hookPayloadOf, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { awaitRecordedBuilds, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';

/**
 * Runs the bundled bin at a session start in the given checkout, configured with the codegraph Policy alone, and
 * returns its run with how long it took, by the live clock.
 */
const timedSessionStart = Effect.fnUntraced(function* (root: string) {
  // Live clock: the bin runs as a real process, whose time only the live clock measures.
  const [took, run] = yield* runBundledBinIn(root, ['hook', 'SessionStart'], hookPayloadOf(sessionStartIn(root))).pipe(Effect.timed, TestClock.withLive);

  return {
    run,
    took,
  };
});

/**
 * A stand-in `codegraph` that syncs without doing anything.
 */
const SYNCING_CODEGRAPH = "#!/bin/sh\necho 'Synced'\n";

layer(NodeServices.layer)('Bundled bin at a session start', (it) => {
  it.effect('the session-start built-ins add their context, and a hook that finds problems still exits 0', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.json': {
          policies: [
            {
              id: 'codegraph',
              use: 'codegraph',
            },
            {
              id: 'workspace-links',
              use: 'workspace-links',
            },
            {
              id: 'worktree-health',
              options: {
                lowDisk: '1 EiB',
              },
              use: 'worktree-health',
            },
          ],
        },
        [INDEX_FILE]: '',
        'node_modules/.bin/codegraph': SYNCING_CODEGRAPH,
        'package.json': {
          name: 'acme',
          workspaces: ['packages/*'],
        },
        'packages/core/package.json': {
          name: '@acme/core',
        },
      });

      yield* fileSystem.chmod(path.join(root, 'node_modules', '.bin', 'codegraph'), 0o755);

      const run = yield* runBundledBinIn(root, ['hook', 'SessionStart'], hookPayloadOf(sessionStartIn(root)));

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, `CodeGraph indexes ${root} and its index was synced at session start.`);
      assert.include(run.stdout, '`@acme/core` is not installed');
      assert.include(run.stdout, `free on the disk of ${root}`);
    });
  });

  it.effect('starts the index build of a checkout without one once, in the background, and returns within the session-start deadline', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);
      yield* writeFiles(root, {
        'harness.config.json': {
          policies: [
            {
              id: 'codegraph',
              use: 'codegraph',
            },
          ],
        },
      });

      const first = yield* timedSessionStart(root);
      const second = yield* timedSessionStart(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));

      assert.deepStrictEqual([first.run.exitCode, second.run.exitCode], [0, 0]);
      assert.include(first.run.stdout, `CodeGraph has no index of ${root} yet, so harness-kit started`);
      assert.include(second.run.stdout, `CodeGraph is still building its index of ${root} in the background`);
      assert.isTrue(Duration.isLessThan(first.took, SESSION_START_DEADLINE), Duration.format(first.took));
      assert.isTrue(Duration.isLessThan(second.took, SESSION_START_DEADLINE), Duration.format(second.took));
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });
});
