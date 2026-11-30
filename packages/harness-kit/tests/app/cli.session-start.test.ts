import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';

import { hookPayloadOf, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';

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
                lowDiskGibibytes: 1e12,
              },
              use: 'worktree-health',
            },
          ],
        },
        'node_modules/.bin/codegraph': SYNCING_CODEGRAPH,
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
});
