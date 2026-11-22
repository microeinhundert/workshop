import { Effect, Schema, Struct, Tuple } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * What storage reports about a stored file without reading it: its media type, its size in bytes and, when known,
 * the version tag that changes whenever the file is replaced.
 */
export const AssetMetadataSchema = Schema.Struct({
  etag: Schema.optionalKey(Schema.String),
  mime: Schema.String,
  size: Schema.Int,
});

/**
 * What storage reports about a stored file without reading it.
 */
export type AssetMetadata = typeof AssetMetadataSchema.Type;

/**
 * The media type and size of a stored file, which the views describing it show.
 */
export const ASSET_TYPE_AND_SIZE_KEYS = Tuple.make('mime', 'size');

/**
 * The fields of a stored file's media type and size, which the views describing it spread.
 */
export const ASSET_TYPE_AND_SIZE_FIELDS = Struct.pick(AssetMetadataSchema.fields, ASSET_TYPE_AND_SIZE_KEYS);

/**
 * A stored file with its metadata and a live handle to its bytes, as a stream or read at once.
 */
export interface StoredAsset extends AssetMetadata {
  readonly body: ReadableStream<Uint8Array> | Uint8Array;
  readonly readBytes: Operation<Uint8Array>;
}

/**
 * A file held in memory as a stored asset, such as an image prepared for the provider that is never written back.
 */
export const assetOfBytes = (data: Uint8Array, mime: string): StoredAsset => {
  return {
    body: data,
    mime,
    readBytes: Effect.succeed(data),
    size: data.length,
  };
};

/**
 * A byte range of a stored file: its start offset and length.
 */
export interface ByteRange {
  readonly length: number;
  readonly offset: number;
}

/**
 * A stored image read in byte ranges, so large results can be inspected without loading them whole.
 */
export interface RangeImageSource {
  readonly read: (offset: number, length: number) => Operation<Uint8Array>;
  readonly size: number;
}
