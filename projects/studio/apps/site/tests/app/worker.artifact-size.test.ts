import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

/**
 * The largest a Worker may be on every Cloudflare Workers plan: 64 MiB of uncompressed bundle. Cloudflare no longer
 * limits the compressed size (Workers limits, "Worker size", since the change of 2026-09-04). The Site's size is
 * checked against it (projects/studio/apps/site/README.md#worker-size).
 */
const WORKER_SIZE_LIMIT_BYTES = 64n * 1024n * 1024n;

/**
 * The size in bytes of the built Worker module, from its file's metadata.
 */
const builtWorkerSize = Effect.fn('builtWorkerSize')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.resolve(import.meta.dirname, '..', '..', 'dist', 'server', 'index.js'));

  return info.size;
});

layer(NodeServices.layer)('Built Worker size', (it) => {
  it.effect('stays within the uncompressed size limit of the Workers plans', () => {
    return Effect.gen(function* () {
      const bytes = yield* builtWorkerSize();

      yield* Effect.logInfo('worker_size').pipe(
        Effect.annotateLogs({
          bytes,
          limitBytes: WORKER_SIZE_LIMIT_BYTES,
        }),
      );

      assert.isTrue(bytes <= WORKER_SIZE_LIMIT_BYTES, `${bytes} bytes exceed ${WORKER_SIZE_LIMIT_BYTES}`);
    });
  });
});
