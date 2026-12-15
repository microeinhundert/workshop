import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { copiedBundle, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';

/**
 * The module the bin's entry loads its program from, read from the entry's text.
 */
const PROGRAM_IMPORT = /import\(`\.\/([^`]+)`\)/u;

layer(NodeServices.layer)('The bin whose program cannot load', (it) => {
  it.effect('exits with 2 and names the build to run, where Node would exit with 1 on an unhandled rejection', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const kit = yield* temporaryDirectory();
      const bin = yield* copiedBundle(kit);
      const entry = yield* fileSystem.readFileString(bin);
      const program = yield* pipe(entry, String.match(PROGRAM_IMPORT), Effect.fromOption);

      // The entry without the chunk it loads its program from, as a build stopped half-way leaves it.
      yield* fileSystem.remove(path.join(path.dirname(bin), program[1] ?? ''));

      const project = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
        },
      });

      const run = yield* runBundleCopyIn(
        {
          bin,
          env: {},
          project,
        },
        ['hook', 'UserPromptSubmit'],
        hookPayload('UserPromptSubmit'),
      );

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'harness-kit could not load its command line');
      assert.include(run.stderr, 'rebuild of the kit that runs at the same moment can cause this');
      assert.include(run.stderr, 'run the command again in a moment');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/harness-kit');
    });
  });
});
