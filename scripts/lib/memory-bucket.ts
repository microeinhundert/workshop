import type { R2Bucket, R2HTTPMetadata } from '@cloudflare/workers-types';
import { Array, Effect, MutableHashMap, Option, Order, Predicate, Schema, String } from 'effect';

/**
 * One stored object: its bytes, the etag assigned on write and its HTTP metadata.
 */
export interface StoredObject {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly etag: string;
  readonly httpMetadata: R2HTTPMetadata | undefined;
}

/**
 * Byte range of a read: `length` bytes starting at `offset`.
 */
interface ByteRange {
  readonly length: number;
  readonly offset: number;
}

/**
 * Options of {@link MemoryBucket.get}: an optional byte range to read.
 */
interface GetOptions {
  readonly range?: ByteRange;
}

/**
 * Conditional-write preconditions, mirroring R2's `onlyIf` etag checks.
 */
interface PutConditions {
  readonly etagDoesNotMatch?: string;
  readonly etagMatches?: string;
}

/**
 * Options of {@link MemoryBucket.put}: metadata to store and preconditions to satisfy.
 */
interface PutOptions {
  readonly httpMetadata?: R2HTTPMetadata;
  readonly onlyIf?: PutConditions;
}

/**
 * Options of {@link MemoryBucket.list}: a key prefix plus R2's cursor pagination.
 */
interface ListOptions {
  readonly cursor?: string;
  readonly limit?: number;
  readonly prefix: string;
}

/**
 * Value a write accepts: raw bytes or a string stored as UTF-8.
 */
export type WrittenValue = ArrayBuffer | string | Uint8Array;

/**
 * Object read through {@link MemoryBucket.get}: a fresh body plus the stored metadata.
 */
interface ObjectBody {
  readonly arrayBuffer: () => Promise<ArrayBuffer>;
  readonly body: null | ReadableStream<Uint8Array>;
  readonly etag: string;
  readonly httpMetadata: R2HTTPMetadata | undefined;
  readonly json: () => Promise<Schema.Json>;
  readonly size: number;
}

/**
 * Metadata read through {@link MemoryBucket.head}.
 */
interface ObjectHead {
  readonly httpMetadata: R2HTTPMetadata | undefined;
  readonly size: number;
}

/**
 * One page of {@link MemoryBucket.list}; `cursor` is present only on a truncated page.
 */
interface ObjectListing {
  readonly cursor?: string;
  readonly objects: readonly { readonly key: string }[];
  readonly truncated: boolean;
}

/**
 * The R2 subset Studio calls. `R2Bucket` is assignable to it, so the stand-in can be handed to the Worker as one.
 */
interface StudioBucket {
  readonly delete: (key: string) => Promise<void>;
  readonly get: (key: string, options?: GetOptions) => Promise<null | ObjectBody>;
  readonly head: (key: string) => Promise<null | ObjectHead>;
  readonly list: (options: ListOptions) => Promise<ObjectListing>;
  readonly put: (key: string, value: WrittenValue, options?: PutOptions) => Promise<null | { readonly etag: string }>;
}

/**
 * Page size R2 uses when a list call sets no limit.
 */
const DEFAULT_LIST_LIMIT = 1000;

/**
 * Whether a key sorts after a listing cursor, so the next page resumes behind it.
 */
const isAfterCursor = Order.isGreaterThan(String.Order);

/**
 * Parses a stored object's text as JSON, as R2's `json()` does.
 */
const decodeJson = Schema.decodeUnknownPromise(Schema.fromJsonString(Schema.Json));

/**
 * Copies a written value into owned bytes, encoding strings as UTF-8 like R2 does.
 */
const toBytes = (value: WrittenValue): Uint8Array<ArrayBuffer> => {
  if (Predicate.isString(value)) {
    return new TextEncoder().encode(value);
  }

  return new Uint8Array(value);
};

/**
 * Narrows stored bytes to the requested range, or returns them whole when no range is given.
 */
const selectRange = (data: Uint8Array<ArrayBuffer>, range: ByteRange | undefined) => {
  if (range === undefined) {
    return data;
  }

  return data.subarray(range.offset, range.offset + range.length);
};

/**
 * Fresh readable view of stored bytes, unlike Miniflare's proxy whose body can be consumed only once.
 */
const objectBody = (stored: StoredObject, range: ByteRange | undefined): ObjectBody => {
  const response = new Response(selectRange(stored.data, range));

  return {
    arrayBuffer: async () => {
      return await response.arrayBuffer();
    },
    body: response.body,
    etag: stored.etag,
    httpMetadata: stored.httpMetadata,
    json: async () => {
      return await decodeJson(await response.text());
    },
    size: stored.data.length,
  };
};

/**
 * One listing page of the sorted keys after the cursor; the cursor of a truncated page is its last key.
 */
const listingPage = (keys: readonly string[], limit: number): ObjectListing => {
  const selected = Array.take(keys, limit);

  const objects = Array.map(selected, (key) => {
    return { key };
  });

  const cursor = Array.last(selected);

  if (keys.length === selected.length || Option.isNone(cursor)) {
    return { objects, truncated: false };
  }

  return { cursor: cursor.value, objects, truncated: true };
};

/**
 * Hands the stand-in to the Worker through the binding type its Environment expects.
 */
const toR2Bucket = (bucket: StudioBucket): R2Bucket => {
  // SAFETY: `R2Bucket` is assignable to `StudioBucket`, and Studio calls only the methods `StudioBucket` declares.
  return bucket as R2Bucket;
};

/**
 * In-memory R2 stand-in for local previews and tests; supports the subset Studio uses.
 * Storage is an Effect `MutableHashMap`; every operation runs as an Effect and resolves through a Promise like a real R2 call,
 * which catches code that accidentally relies on synchronous storage. See CONVENTIONS.md for why this does not use Miniflare.
 */
export class MemoryBucket implements StudioBucket {
  /**
   * Stored objects by key; tests inspect it directly.
   */
  readonly objects = MutableHashMap.empty<string, StoredObject>();

  /**
   * Counter behind the etags, so every write gets a new one.
   */
  #sequence = 0;

  /**
   * Exposes this stand-in through the Workers binding type Studio's Environment expects.
   */
  asR2Bucket(): R2Bucket {
    return toR2Bucket(this);
  }

  /**
   * Deletes an object; deleting a missing key succeeds, as in R2.
   */
  async delete(key: string) {
    await Effect.runPromise(
      Effect.sync(() => {
        MutableHashMap.remove(this.objects, key);
      }),
    );
  }

  /**
   * Reads an object, optionally a byte range of it, or resolves null when the key is missing.
   */
  async get(key: string, options: GetOptions = {}) {
    return await Effect.runPromise(
      Effect.sync(() => {
        return Option.match(MutableHashMap.get(this.objects, key), {
          onNone: () => {
            return null;
          },
          onSome: (stored) => {
            return objectBody(stored, options.range);
          },
        });
      }),
    );
  }

  /**
   * Reads an object's metadata without its body, or resolves null when the key is missing.
   */
  async head(key: string) {
    return await Effect.runPromise(
      Effect.sync(() => {
        return Option.match(MutableHashMap.get(this.objects, key), {
          onNone: () => {
            return null;
          },
          onSome: (stored): ObjectHead => {
            return { httpMetadata: stored.httpMetadata, size: stored.data.length };
          },
        });
      }),
    );
  }

  /**
   * Lists keys under a prefix in lexicographic order, one page at a time.
   * The returned cursor is the last key of a truncated page; the next page starts after it.
   */
  async list({ cursor, limit = DEFAULT_LIST_LIMIT, prefix }: ListOptions) {
    return await Effect.runPromise(
      Effect.sync(() => {
        const keys = Array.filter(Array.fromIterable(MutableHashMap.keys(this.objects)), (key) => {
          return String.startsWith(prefix)(key) && (cursor === undefined || isAfterCursor(key, cursor));
        });

        return listingPage(Array.sort(keys, String.Order), limit);
      }),
    );
  }

  /**
   * Writes an object when its preconditions hold and resolves its new etag, or null when they fail.
   */
  async put(key: string, value: WrittenValue, options: PutOptions = {}) {
    return await Effect.runPromise(
      Effect.sync(() => {
        if (!this.#satisfies(key, options.onlyIf)) {
          return null;
        }

        this.#sequence += 1;
        const etag = `${this.#sequence}`;
        MutableHashMap.set(this.objects, key, { data: toBytes(value), etag, httpMetadata: options.httpMetadata });

        return { etag };
      }),
    );
  }

  /**
   * Whether a conditional write may proceed: `etagDoesNotMatch: '*'` requires a new key,
   * and `etagMatches` requires the current etag.
   */
  #satisfies(key: string, conditions: PutConditions = {}) {
    if (conditions.etagDoesNotMatch === '*' && MutableHashMap.has(this.objects, key)) {
      return false;
    }

    if (conditions.etagMatches === undefined) {
      return true;
    }

    return Option.exists(MutableHashMap.get(this.objects, key), (stored) => {
      return stored.etag === conditions.etagMatches;
    });
  }
}
