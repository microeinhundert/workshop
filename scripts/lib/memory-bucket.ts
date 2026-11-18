import type { R2Bucket } from '@cloudflare/workers-types';

interface HttpMetadata {
  contentType?: string;
}

interface StoredObject {
  data: Uint8Array<ArrayBuffer>;
  etag: string;
  httpMetadata?: HttpMetadata;
}

interface GetOptions {
  range?: { length: number; offset: number };
}

interface PutConditions {
  etagDoesNotMatch?: string;
  etagMatches?: string;
}

interface PutOptions {
  httpMetadata?: HttpMetadata;
  onlyIf?: PutConditions;
}

interface ListOptions {
  cursor?: string;
  limit?: number;
  prefix: string;
}

const DEFAULT_LIST_LIMIT = 1000;

/** Resolves on a later microtask, as a real R2 call would. */
const settle = async <Value>(value: Value): Promise<Value> => {
  return await Promise.resolve(value);
};

const toBytes = (value: string | ArrayBuffer | Uint8Array) => {
  if (typeof value === 'string') {
    return new TextEncoder().encode(value);
  }
  return new Uint8Array(value);
};

const selectRange = (data: Uint8Array<ArrayBuffer>, range: GetOptions['range']) => {
  if (range === undefined) {
    return data;
  }
  return data.subarray(range.offset, range.offset + range.length);
};

/** In-memory R2 stand-in for local previews and tests; supports the subset Studio uses. */
export class MemoryBucket {
  readonly objects = new Map<string, StoredObject>();
  #sequence = 0;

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

  async head(key: string) {
    const stored = this.objects.get(key);
    if (stored === undefined) {
      return await settle(null);
    }
    return await settle({ httpMetadata: stored.httpMetadata, size: stored.data.length });
  }

  async put(key: string, value: string | ArrayBuffer | Uint8Array, options: PutOptions = {}) {
    if (!this.#satisfies(key, options.onlyIf)) {
      return await settle(null);
    }
    this.#sequence += 1;
    const etag = String(this.#sequence);
    this.objects.set(key, { data: toBytes(value), etag, httpMetadata: options.httpMetadata });
    return await settle({ etag });
  }

  async delete(key: string) {
    this.objects.delete(key);
    await settle(undefined);
  }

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

  /** Exposes this stand-in through the Workers binding type Studio's Environment expects. */
  asR2Bucket(): R2Bucket {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The stand-in implements only the R2 subset Studio calls.
    return this as unknown as R2Bucket;
  }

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
