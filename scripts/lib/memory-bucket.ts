import type { R2Bucket } from '@cloudflare/workers-types';

interface StoredObject {
  data: Uint8Array<ArrayBuffer>;
  etag: string;
  httpMetadata?: { contentType?: string };
}

interface GetOptions {
  range?: { length: number; offset: number };
}

interface PutOptions {
  httpMetadata?: { contentType?: string };
  onlyIf?: { etagDoesNotMatch?: string; etagMatches?: string };
}

interface ListOptions {
  cursor?: string;
  limit?: number;
  prefix: string;
}

/** In-memory R2 stand-in for local previews and tests; supports the subset Studio uses. */
export class MemoryBucket {
  readonly objects = new Map<string, StoredObject>();
  #sequence = 0;

  async get(key: string, options: GetOptions = {}) {
    const stored = this.objects.get(key);
    if (stored === undefined) {
      return await Promise.resolve(null);
    }
    const selected = options.range === undefined ? stored.data : stored.data.subarray(options.range.offset, options.range.offset + options.range.length);
    const response = new Response(selected);
    return {
      arrayBuffer: async () => {
        return await response.arrayBuffer();
      },
      body: response.body,
      etag: stored.etag,
      httpMetadata: stored.httpMetadata,
      json: async () => {
        return (await response.json()) as unknown;
      },
      size: stored.data.length,
    };
  }

  async head(key: string) {
    const stored = this.objects.get(key);
    return await Promise.resolve(stored === undefined ? null : { httpMetadata: stored.httpMetadata, size: stored.data.length });
  }

  async put(key: string, value: string | ArrayBuffer | Uint8Array, options: PutOptions = {}) {
    if (options.onlyIf?.etagDoesNotMatch === '*' && this.objects.has(key)) {
      return await Promise.resolve(null);
    }
    if (options.onlyIf?.etagMatches !== undefined && this.objects.get(key)?.etag !== options.onlyIf.etagMatches) {
      return await Promise.resolve(null);
    }
    this.#sequence += 1;
    const etag = String(this.#sequence);
    const data = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
    this.objects.set(key, { data, etag, httpMetadata: options.httpMetadata });
    return await Promise.resolve({ etag });
  }

  async delete(key: string) {
    this.objects.delete(key);
    await Promise.resolve();
  }

  async list({ cursor, limit = 1000, prefix }: ListOptions) {
    const keys = [...this.objects.keys()].filter((key) => key.startsWith(prefix)).toSorted();
    const remaining = cursor === undefined ? keys : keys.filter((key) => key > cursor);
    const selected = remaining.slice(0, limit);
    const truncated = remaining.length > selected.length;
    return await Promise.resolve({
      objects: selected.map((key) => {
        return { key };
      }),
      truncated,
      ...(truncated ? { cursor: selected.at(-1) } : {}),
    });
  }

  /** Exposes this stand-in through the Workers binding type Studio's Environment expects. */
  asR2Bucket(): R2Bucket {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The stand-in implements only the R2 subset Studio calls.
    return this as unknown as R2Bucket;
  }
}
