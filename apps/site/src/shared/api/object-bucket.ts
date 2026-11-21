import type { Schema } from 'effect';

/**
 * HTTP metadata stored with an object; Studio records only its content type.
 */
export interface ObjectHttpMetadata {
  readonly contentType?: string;
}

/**
 * Size and HTTP metadata of a stored object, as a metadata-only read returns them.
 */
export interface ObjectMetadata {
  readonly httpMetadata?: ObjectHttpMetadata | undefined;
  readonly size: number;
}

/**
 * The version tag a write assigns to an object; conditional writes compare against it.
 */
export interface ObjectVersion {
  readonly etag: string;
}

/**
 * A stored object together with its contents, readable once as a stream, bytes or JSON.
 */
export interface ObjectBody extends ObjectMetadata, ObjectVersion {
  readonly arrayBuffer: () => Promise<ArrayBuffer>;
  readonly body: null | ReadableStream<Uint8Array>;
  readonly json: () => Promise<Schema.Json>;
}

/**
 * Byte range of a partial read: `length` bytes starting at `offset`.
 */
export interface ObjectRange {
  readonly length: number;
  readonly offset: number;
}

/**
 * Options of a read; a range limits it to part of the object.
 */
export interface ObjectReadOptions {
  readonly range?: ObjectRange;
}

/**
 * Preconditions of a conditional write: the stored etag must match, or no object may exist (`etagDoesNotMatch: '*'`).
 */
export interface ObjectWriteCondition {
  readonly etagDoesNotMatch?: string;
  readonly etagMatches?: string;
}

/**
 * Options of a write: metadata to store and preconditions to satisfy.
 */
export interface ObjectWriteOptions {
  readonly httpMetadata?: ObjectHttpMetadata;
  readonly onlyIf?: ObjectWriteCondition | undefined;
}

/**
 * Options of a listing: a key prefix plus cursor pagination.
 */
export interface ObjectListOptions {
  readonly cursor?: string;
  readonly limit?: number;
  readonly prefix: string;
}

/**
 * Keys of the objects on one listing page.
 */
type ListedObjects = readonly {
  readonly key: string;
}[];

/**
 * One page of a listing: either complete, or truncated with the cursor that continues it.
 */
export type ObjectListing =
  | {
      readonly cursor: string;
      readonly objects: ListedObjects;
      readonly truncated: true;
    }
  | {
      readonly objects: ListedObjects;
      readonly truncated: false;
    };

/**
 * Values a write accepts: raw bytes or a string stored as UTF-8.
 */
export type ObjectValue = string | Uint8Array;

/**
 * The R2 bucket binding as Studio uses it: only the operations Studio calls, typed with Web-standard types.
 * `delete` takes one key or a batch of up to 1000 keys, as R2 does.
 * The Workers R2 binding provides them at runtime; tests provide an in-memory implementation.
 */
export interface ObjectBucket {
  readonly delete: (keys: readonly string[] | string) => Promise<void>;
  readonly get: (key: string, options?: ObjectReadOptions) => Promise<null | ObjectBody>;
  readonly head: (key: string) => Promise<null | ObjectMetadata>;
  readonly list: (options: ObjectListOptions) => Promise<ObjectListing>;
  readonly put: (key: string, value: ObjectValue, options?: ObjectWriteOptions) => Promise<null | ObjectVersion>;
}
