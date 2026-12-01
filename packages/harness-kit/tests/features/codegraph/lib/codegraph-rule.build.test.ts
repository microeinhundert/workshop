import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { BUILD_IDLE_LIMIT } from '#src/features/codegraph/model/codegraph-build.ts';
import { awaitEndedBuildLog, awaitRecordedBuilds, recordedArguments, releaseBuild, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy with its default options at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(CODEGRAPH_CONSTRUCTOR, cwd, {});
};

/**
 * The log of the background build in the git checkout at the given root.
 */
const buildLogIn = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return path.join(root, '.git', 'harness-kit', 'codegraph-index.log');
});

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR in a checkout without an index', (it) => {
  it.effect('starts `codegraph init --yes` in the background in a git checkout without an index, and says so without waiting for it', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);

      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root));

      assert.include(context, `CodeGraph has no index of ${root} yet, so harness-kit started \`npx codegraph init --yes\` there in the background, without waiting for it; its output goes to ${log}.`);
      assert.include(context, 'harness-kit: codegraph init ended with exit code 0');
      assert.include(context, 'codegraph_explore');
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('starts the build once: a session start while it runs says it is still building and starts none', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);

      yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      yield* TestClock.withLive(awaitRecordedBuilds(root));
      const again = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root));

      assert.include(again, `CodeGraph is still building its index of ${root} in the background, started at an earlier session start`);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('syncs the index once the background build has written it', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);

      yield* startIn(root);
      yield* releaseBuild(root);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(root));
      const context = yield* startIn(root);
      const recorded = yield* recordedArguments(root);

      assert.include(context, 'its index was synced at session start');
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('says how to build the index by hand when the background build failed, and starts no other', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(1);
      const log = yield* buildLogIn(root);

      yield* startIn(root);
      yield* releaseBuild(root);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(root));
      yield* fileSystem.remove(path.join(root, '.codegraph'), {
        recursive: true,
      });
      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root));

      assert.include(context, `CodeGraph could not sync its index of ${root} at session start (the background \`codegraph init --yes\` exited with code 1 and left no index; its output is in ${log})`);
      assert.include(context, '`npx codegraph init --yes`');
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('says the background build stopped without finishing when its log has not changed for long', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);
      yield* writeFiles(root, {
        '.git/harness-kit/codegraph-index.log': 'Indexing\n',
      });
      yield* fileSystem.utimes(log, 0, 0);
      yield* TestClock.adjust(Duration.sum(BUILD_IDLE_LIMIT, Duration.minutes(1)));

      const context = yield* startIn(root);

      assert.include(context, `(the background \`codegraph init --yes\` stopped without finishing; its output is in ${log})`);
    });
  });
});
