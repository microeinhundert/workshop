import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

/**
 * The largest a Worker may be on every Cloudflare Workers plan: 64 MiB of uncompressed bundle. Cloudflare no longer
 * limits the compressed size (Workers limits, "Worker size", since the change of 2026-09-04). The Site's size is checked
 * against it (README, "Worker size").
 */
const WORKER_SIZE_LIMIT_BYTES = 64 * 1024 * 1024;

/**
 * Reads the built Worker module's bytes.
 */
const readBuiltWorker = Effect.fn('readBuiltWorker')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFile(path.resolve(import.meta.dirname, '..', '..', 'dist', 'server', 'index.js'));
});

layer(NodeServices.layer)('Built Worker size', (it) => {
  it.effect('stays within the uncompressed size limit of the Workers plans', () => {
    return Effect.gen(function* () {
      const built = yield* readBuiltWorker();

      yield* Effect.logInfo('worker_size').pipe(
        Effect.annotateLogs({
          bytes: built.byteLength,
          limitBytes: WORKER_SIZE_LIMIT_BYTES,
        }),
      );

      assert.isAtMost(built.byteLength, WORKER_SIZE_LIMIT_BYTES);
    });
  });
});
