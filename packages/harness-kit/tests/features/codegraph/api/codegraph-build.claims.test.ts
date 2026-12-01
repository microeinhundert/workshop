import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { interruptedAfterClaim } from '#tests/helpers/claim-interruption.ts';
import { indexedWorktree } from '#tests/helpers/codegraph-explore.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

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
});
