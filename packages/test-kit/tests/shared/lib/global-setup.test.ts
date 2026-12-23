import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Layer, MutableRef } from 'effect';

import { runGlobalSetup } from '#src/shared/lib/global-setup.ts';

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

/**
 * Records `event` in `events`.
 */
const record = (events: MutableRef.MutableRef<readonly string[]>, event: string) => {
  return Effect.sync(() => {
    MutableRef.update(events, Array.append(event));
  });
};

/**
 * A scoped layer that records when it is built and when it is released.
 */
const recordedLayer = (events: MutableRef.MutableRef<readonly string[]>) => {
  return Layer.effectDiscard(
    Effect.acquireRelease(record(events, 'layer built'), () => {
      return record(events, 'layer released');
    }),
  );
};

/**
 * A global setup that records when its own finalizer runs.
 */
const recordedSetup = (events: MutableRef.MutableRef<readonly string[]>) => {
  return Effect.addFinalizer(() => {
    return record(events, 'setup released');
  });
};

layer(NodeServices.layer)('runGlobalSetup', (it) => {
  it.effect("keeps a scoped layer's resources until the teardown, released after the setup's own finalizers", () => {
    return Effect.gen(function* () {
      const events = MutableRef.make<readonly string[]>([]);

      const teardown = yield* Effect.promise(() => {
        return runGlobalSetup(recordedSetup(events), recordedLayer(events));
      });

      const untilTeardown = MutableRef.get(events);

      yield* Effect.promise(teardown);

      assert.deepStrictEqual(untilTeardown, ['layer built']);
      assert.deepStrictEqual(MutableRef.get(events), ['layer built', 'setup released', 'layer released']);
    });
  });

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
          catch: thrownText,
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
