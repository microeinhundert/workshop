import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path } from 'effect';

import { syncIndexAlone } from '#src/features/codegraph/api/codegraph-sync.ts';
import { interruptedAfterClaim } from '#tests/helpers/claim-interruption.ts';
import { indexedWorktree } from '#tests/helpers/codegraph-explore.ts';
import { RECORDED_ARGUMENTS } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The sync lock of the git checkout at `root`, stale after a minute.
 */
const lockOf = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return {
    file: path.join(root, '.git', 'harness-kit', 'codegraph-sync.lock'),
    staleAfter: Duration.minutes(1),
  };
});

layer(SESSION_STATE_LAYER)('The sync lock the codegraph Policy claims', (it) => {
  it.effect('is not left behind when a sync is interrupted between taking the lock and syncing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* indexedWorktree();
      const lock = yield* lockOf(root);

      yield* interruptedAfterClaim(syncIndexAlone(path.join(root, 'node_modules', '.bin', 'codegraph'), root, lock));
      const left = yield* fileSystem.readDirectory(path.join(root, '.git', 'harness-kit'));
      const synced = yield* fileSystem.exists(path.join(root, RECORDED_ARGUMENTS));

      assert.deepStrictEqual(left, []);
      assert.isFalse(synced);
    });
  });

  it.effect('is left to the call that holds it by the time the sync ends: a call releases only its own', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* indexedWorktree();
      const lock = yield* lockOf(root);
      const bin = path.join(root, 'node_modules', '.bin', 'codegraph');
      yield* fileSystem.writeFileString(bin, '#!/bin/sh\nrm -f "$2/.git/harness-kit/codegraph-sync.lock"\nprintf other > "$2/.git/harness-kit/codegraph-sync.lock"\n');

      const synced = yield* syncIndexAlone(bin, root, lock);
      const holder = yield* fileSystem.readFileString(lock.file);

      assert.isTrue(synced);
      assert.strictEqual(holder, 'other');
    });
  });
});
