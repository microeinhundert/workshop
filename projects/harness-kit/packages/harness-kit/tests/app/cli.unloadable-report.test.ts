import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { copiedBundle, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';

/**
 * The start of the name of the chunk that writes a failure with a user message, which the bin loads only to report one.
 */
const REPORT_CHUNK = 'user-message-report-';

/**
 * A copy of the bundle without its report chunk, as an install that lost it, and the path of the copy's bin.
 */
const bundleWithoutReport = Effect.fn('bundleWithoutReport')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kit = yield* temporaryDirectory();
  const bin = yield* copiedBundle(kit);
  const dist = path.dirname(bin);
  const files = yield* fileSystem.readDirectory(dist);
  const reports = Array.filter(files, String.startsWith(REPORT_CHUNK));

  yield* Effect.forEach(
    reports,
    (file) => {
      return fileSystem.remove(path.join(dist, file));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {
    bin,
    removed: reports,
  };
});

layer(NodeServices.layer)('A hook whose failure report cannot load', (it) => {
  it.effect('still blocks with its reason on standard error, and names the report that could not load', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { bin, removed } = yield* bundleWithoutReport();

      const project = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'stamped',
              options: {
                exemptTrackedByGit: false,
                glob: 'db/*.rb',
                nameRegex: '^([0-9]{14})_',
              },
              use: 'new-file',
            },
          ],
        },
      });

      const run = yield* runBundleCopyIn(
        {
          bin,
          env: {},
          project,
        },
        ['hook', 'PreToolUse'],
        hookPayloadOf(preToolUse(`echo changed > ${path.join(project, 'db', '19990101000000_old.rb')}`)),
      );

      assert.lengthOf(removed, 1);
      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'carries the timestamp 19990101000000, which is not within 15 minutes of the current UTC time');
      assert.include(run.stderr, 'harness-kit could not load its failure report');
      assert.include(run.stderr, 'rebuild of the kit that runs at the same moment can cause this');
    });
  });
});
