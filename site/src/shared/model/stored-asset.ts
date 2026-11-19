import type { Operation } from '@/shared/model/operation';

export interface AssetMetadata {
  readonly etag?: string;
  readonly mime: string;
  readonly size: number;
}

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
