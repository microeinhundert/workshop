import type { R2Bucket } from '@cloudflare/workers-types';

/**
 * The HTTP metadata subset Studio stores with an object.
 */
interface HttpMetadata {
  contentType?: string;
}

/**
 * One stored object: its bytes, the etag assigned on write and its HTTP metadata.
 */
interface StoredObject {
  data: Uint8Array<ArrayBuffer>;
  etag: string;
  httpMetadata?: HttpMetadata;
}

/**
 * Options of {@link MemoryBucket.get}: an optional byte range to read.
 */
interface GetOptions {
  range?: { length: number; offset: number };
}

/**
 * Conditional-write preconditions, mirroring R2's `onlyIf` etag checks.
 */
interface PutConditions {
  etagDoesNotMatch?: string;
  etagMatches?: string;
}

/**
 * Options of {@link MemoryBucket.put}: metadata to store and preconditions to satisfy.
 */
interface PutOptions {
  httpMetadata?: HttpMetadata;
  onlyIf?: PutConditions;
}

/**
 * Options of {@link MemoryBucket.list}: a key prefix plus R2's cursor pagination.
 */
interface ListOptions {
  cursor?: string;
  limit?: number;
  prefix: string;
}

/**
 * Page size R2 uses when a list call sets no limit.
 */
const DEFAULT_LIST_LIMIT = 1000;

/**
 * Resolves on a later microtask, as a real R2 call would.
 * Keeping every call asynchronous catches code that accidentally relies on synchronous storage.
 */
const settle = async <Value>(value: Value): Promise<Value> => {
  return await Promise.resolve(value);
};

/**
 * Copies a written value into owned bytes, encoding strings as UTF-8 like R2 does.
 */
const toBytes = (value: ArrayBuffer | string | Uint8Array) => {
  if (typeof value === 'string') {
    return new TextEncoder().encode(value);
  }

  return new Uint8Array(value);
};

/**
 * Narrows stored bytes to the requested range, or returns them whole when no range is given.
 */
const selectRange = (data: Uint8Array<ArrayBuffer>, range: GetOptions['range']) => {
  if (range === undefined) {
    return data;
  }

  return data.subarray(range.offset, range.offset + range.length);
};

/**
 * In-memory R2 stand-in for local previews and tests; supports the subset Studio uses.
 * See CONVENTIONS.md for why this does not use Miniflare.
 */
export class MemoryBucket {
  /**
   * Stored objects by key; tests inspect it directly.
   */
  readonly objects = new Map<string, StoredObject>();

  /**
   * Counter behind the etags, so every write gets a new one.
   */
  #sequence = 0;

  /**
   * Exposes this stand-in through the Workers binding type Studio's Environment expects.
   */
  asR2Bucket(): R2Bucket {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The stand-in implements only the R2 subset Studio calls.
    return this as unknown as R2Bucket;
  }

  /**
   * Deletes an object; deleting a missing key succeeds, as in R2.
   */
  async delete(key: string) {
    this.objects.delete(key);
    await settle(undefined);
  }

  /**
   * Reads an object, optionally a byte range of it, or resolves null when the key is missing.
   * Each call returns a fresh body, unlike Miniflare's proxy whose body can be consumed only once.
   */
  async get(key: string, options: GetOptions = {}) {
    const stored = this.objects.get(key);

    if (stored === undefined) {
      return await settle(null);
    }

    const response = new Response(selectRange(stored.data, options.range));

    return await settle({
      arrayBuffer: async () => {
        return await response.arrayBuffer();
      },
      body: response.body,
      etag: stored.etag,
      httpMetadata: stored.httpMetadata,
      json: async () => {
        const parsed: unknown = await response.json();

        return parsed;
      },
      size: stored.data.length,
    });
  }

  /**
   * Reads an object's metadata without its body, or resolves null when the key is missing.
   */
  async head(key: string) {
    const stored = this.objects.get(key);

    if (stored === undefined) {
      return await settle(null);
    }

    return await settle({ httpMetadata: stored.httpMetadata, size: stored.data.length });
  }

  /**
   * Lists keys under a prefix in lexicographic order, one page at a time.
   * The returned cursor is the last key of a truncated page; the next page starts after it.
   */
  async list({ cursor, limit = DEFAULT_LIST_LIMIT, prefix }: ListOptions) {
    const keys = [...this.objects.keys()]
      .filter((key) => {
        return key.startsWith(prefix) && (cursor === undefined || key > cursor);
      })
      .toSorted();

    const selected = keys.slice(0, limit);
    const isTruncated = keys.length > selected.length;

    return await settle({
      objects: selected.map((key) => {
        return { key };
      }),
      truncated: isTruncated,
      ...(isTruncated ? { cursor: selected.at(-1) } : {}),
    });
  }

  /**
   * Writes an object when its preconditions hold and resolves its new etag, or null when they fail.
   */
  async put(key: string, value: ArrayBuffer | string | Uint8Array, options: PutOptions = {}) {
    if (!this.#satisfies(key, options.onlyIf)) {
      return await settle(null);
    }

    this.#sequence += 1;
    const etag = String(this.#sequence);
    this.objects.set(key, { data: toBytes(value), etag, httpMetadata: options.httpMetadata });

    return await settle({ etag });
  }

  /**
   * Whether a conditional write may proceed: `etagDoesNotMatch: '*'` requires a new key,
   * and `etagMatches` requires the current etag.
   */
  #satisfies(key: string, conditions: PutConditions = {}) {
    if (conditions.etagDoesNotMatch === '*' && this.objects.has(key)) {
      return false;
    }

    if (conditions.etagMatches === undefined) {
      return true;
    }

    return this.objects.get(key)?.etag === conditions.etagMatches;
  }
}
