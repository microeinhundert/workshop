import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

/**
 * The largest a Worker module may be once compressed on the Cloudflare Workers Free plan, which is the strictest plan
 * (the Paid plan allows 10 MB): 3 MB, counted here as 3,000,000 bytes. The Site's size limit is checked against it
 * (README, "Worker size").
 */
const WORKERS_COMPRESSED_LIMIT_BYTES = 3_000_000;

/**
 * Reads the built Worker module's bytes.
 */
const readBuiltWorker = Effect.fn('readBuiltWorker')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFile(path.resolve(import.meta.dirname, '..', '..', 'dist', 'server', 'index.js'));
});

/**
 * The size of some bytes once gzipped, as Cloudflare compresses a Worker module it accepts.
 */
const gzippedBytes = (bytes: Uint8Array<ArrayBuffer>) => {
  return Effect.promise(() => {
    return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  }).pipe(
    Effect.map((compressed) => {
      return compressed.byteLength;
    }),
  );
};

layer(NodeServices.layer)('Built Worker size', (it) => {
  it.effect('stays within the compressed size limit of the Workers Free plan', () => {
    return Effect.gen(function* () {
      const built = yield* readBuiltWorker();
      const bytes = yield* gzippedBytes(new Uint8Array(built));

      yield* Effect.logInfo('worker_compressed_size').pipe(
        Effect.annotateLogs({
          compressedBytes: bytes,
          limitBytes: WORKERS_COMPRESSED_LIMIT_BYTES,
        }),
      );

      assert.isAtMost(bytes, WORKERS_COMPRESSED_LIMIT_BYTES);
    });
  });
});
