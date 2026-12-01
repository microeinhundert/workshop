import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, MutableRef } from 'effect';

import { runGlobalSetup } from '#tests/helpers/global-setup.ts';

/**
 * What the failing setup fails with.
 */
const SETUP_FAILURE = 'the setup failed';

/**
 * A global setup that makes a folder for the run, which its scope removes, and hands it to `made`.
 */
const folderSetup = Effect.fnUntraced(function* (made: MutableRef.MutableRef<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  MutableRef.set(made, folder);
});

layer(NodeServices.layer)('runGlobalSetup', (it) => {
  it.effect("runs the setup with its layer's services and leaves what its scope holds to the teardown", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const made = MutableRef.make('');

      const teardown = yield* Effect.promise(() => {
        return runGlobalSetup(folderSetup(made), NodeServices.layer);
      });

      const keptUntilTeardown = yield* fileSystem.exists(MutableRef.get(made));

      yield* Effect.promise(teardown);

      const keptAfterTeardown = yield* fileSystem.exists(MutableRef.get(made));

      assert.deepStrictEqual([keptUntilTeardown, keptAfterTeardown], [true, false]);
    });
  });

  it.effect('releases what a failed setup acquired and rejects with its failure', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const made = MutableRef.make('');

      const rejection = yield* Effect.flip(
        Effect.tryPromise({
          catch: String,
          try: () => {
            return runGlobalSetup(folderSetup(made).pipe(Effect.andThen(Effect.fail(SETUP_FAILURE))), NodeServices.layer);
          },
        }),
      );

      const kept = yield* fileSystem.exists(MutableRef.get(made));

      assert.strictEqual(rejection, SETUP_FAILURE);
      assert.isFalse(kept);
    });
  });
});
