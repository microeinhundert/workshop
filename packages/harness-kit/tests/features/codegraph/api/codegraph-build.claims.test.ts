import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { restartIndexBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { BUILD_IDLE_LIMIT } from '#src/features/codegraph/model/codegraph-build.ts';
import { interruptedAfterClaim } from '#tests/helpers/claim-interruption.ts';
import { indexedWorktree } from '#tests/helpers/codegraph-explore.ts';
import { awaitRecordedBuilds, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The text of a build log a build left without its end line.
 */
const ABANDONED = 'Indexing\n';

/**
 * A git checkout without an index whose build log a build abandoned long ago, the test clock moved past the idle limit:
 * the checkout's root, its build log and its stand-in `codegraph`.
 */
const staleBuild = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* unindexedCheckout(0);
  const log = path.join(root, '.git', 'harness-kit', 'codegraph-index.log');
  yield* writeFiles(root, {
    '.git/harness-kit/codegraph-index.log': ABANDONED,
  });
  yield* fileSystem.utimes(log, 0, 0);
  yield* TestClock.adjust(Duration.sum(BUILD_IDLE_LIMIT, Duration.minutes(1)));

  return {
    bin: path.join(root, 'node_modules', '.bin', 'codegraph'),
    log,
    root,
  };
});

layer(SESSION_STATE_LAYER)('The build log the codegraph Policy claims', (it) => {
  it.effect('is not left behind when the start of a build is interrupted between claiming the log and starting the build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* indexedWorktree();
      const log = path.join(root, '.git', 'harness-kit', 'codegraph-index.log');

      yield* interruptedAfterClaim(startIndexBuild(path.join(root, 'node_modules', '.bin', 'codegraph'), root, log));
      const left = yield* fileSystem.exists(log);

      assert.isFalse(left);
    });
  });

  it.effect('is cleared when stale under the clearing mutex, which it leaves behind no more, and a new build starts', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, log, root } = yield* staleBuild();

      const started = yield* restartIndexBuild(bin, root, log);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));
      const mutex = yield* fileSystem.exists(`${log}.clearing`);

      assert.isTrue(started);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
      assert.isFalse(mutex);
    });
  });

  it.effect('is left alone, stale or not, while another call holds the clearing mutex', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, log, root } = yield* staleBuild();
      yield* fileSystem.makeDirectory(`${log}.clearing`);

      const started = yield* restartIndexBuild(bin, root, log);
      const text = yield* fileSystem.readFileString(log);

      assert.isFalse(started);
      assert.strictEqual(text, ABANDONED);
    });
  });
});
