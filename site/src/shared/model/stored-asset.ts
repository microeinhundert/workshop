import { Schema, Struct } from 'effect';

import type { Operation } from '@/shared/model/operation';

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
export const ASSET_TYPE_AND_SIZE_KEYS = ['mime', 'size'] as const;

/**
 * The fields of a stored file's media type and size, which the views describing it spread.
 */
export const ASSET_TYPE_AND_SIZE_FIELDS = Struct.pick(AssetMetadataSchema.fields, ASSET_TYPE_AND_SIZE_KEYS);

export interface StoredAsset extends AssetMetadata {
  readonly body: ReadableStream<Uint8Array> | Uint8Array;
  readonly readBytes: Operation<Uint8Array>;
}

export interface ByteRange {
  readonly length: number;
  readonly offset: number;
}

export interface RangeImageSource {
  readonly read: (offset: number, length: number) => Operation<Uint8Array>;
  readonly size: number;
}
