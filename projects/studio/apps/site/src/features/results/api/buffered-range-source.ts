import { ByteSize, Cache, Effect, Number } from 'effect';
import type { ImageSource, ImageSourceReadOptions } from 'purejsimage/browser';

import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Read blocks cached per source; codecs mostly read forward, so two blocks absorb small look-backs.
 */
const MAX_CACHED_BLOCKS = 2;

/**
 * Size of one buffered range read from storage: large enough that a typical FLUX original of about 5 MiB is read in
 * one storage request, small enough that the cached blocks stay far below the decoder's memory limit.
 */
const READ_BLOCK_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(8));

/**
 * A source together with the cache of its blocks, keyed by block start offset.
 */
interface BlockedSource {
  readonly blocks: Cache.Cache<number, Uint8Array, StudioFailure>;
  readonly source: RangeImageSource;
}

/**
 * Serves one codec read. A read inside one block comes from the block cache; a read that spans blocks goes straight
 * to storage.
 */
const readRange = Effect.fnUntraced(function* ({ blocks, source }: BlockedSource, offset: number, length: number) {
  const amount = Number.min(length, source.size - offset);

  if (amount <= 0) {
    return new Uint8Array();
  }

  const start = Math.floor(offset / READ_BLOCK_BYTES) * READ_BLOCK_BYTES;

  if (offset + amount > start + READ_BLOCK_BYTES) {
    return yield* source.read(offset, amount);
  }

  const block = yield* Cache.get(blocks, start);

  return block.subarray(offset - start, offset - start + amount);
});

/**
 * Adapts a range-readable source to the codec's reader, which `inspect` of the preview renderer uses to read an
 * original's dimensions without loading it whole (a render reads the whole original once instead). Blocks of
 * {@link READ_BLOCK_BYTES} are kept in a small least-recently-used `Cache`, avoiding a storage request for every codec
 * read; concurrent reads of one block share its lookup. The foreign codec requires Promise callbacks, so reads run on
 * the calling fiber's services (scheduler, clock, tracer) rather than a separate runtime, and the codec's abort signal
 * interrupts the read in flight.
 */
export const bufferedSource = Effect.fnUntraced(function* (source: RangeImageSource) {
  const blocks = yield* Cache.make({
    capacity: MAX_CACHED_BLOCKS,
    lookup: (start: number) => {
      return source.read(start, Number.min(READ_BLOCK_BYTES, source.size - start));
    },
  });

  const services = yield* Effect.context();
  const runPromise = Effect.runPromiseWith(services);

  const reader: ImageSource = {
    read: (offset: number, length: number, options?: ImageSourceReadOptions) => {
      return runPromise(
        readRange(
          {
            blocks,
            source,
          },
          offset,
          length,
        ),
        {
          signal: options?.signal,
        },
      );
    },
    size: source.size,
  };

  return reader;
});
