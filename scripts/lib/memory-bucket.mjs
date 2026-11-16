// Shared R2 stand-in for local development and regression tests.
export class MemoryBucket {
  map = new Map();
  sequence = 0;
  async get(k, opts = {}) {
    const v = this.map.get(k);
    if (!v) return null;
    const selected = opts.range
      ? v.data.subarray(opts.range.offset, opts.range.offset + opts.range.length)
      : v.data;
    return {
      etag: v.etag,
      size: v.data.length,
      body: selected,
      json: async () => JSON.parse(new TextDecoder().decode(selected)),
      arrayBuffer: async () =>
        selected.buffer.slice(
          selected.byteOffset,
          selected.byteOffset + selected.byteLength,
        ),
      httpMetadata: v.meta,
    };
  }
  async head(k) {
    const v = this.map.get(k);
    return v ? { size: v.data.length, httpMetadata: v.meta } : null;
  }
  async put(k, value, opts = {}) {
    if (opts.onlyIf?.etagDoesNotMatch === '*' && this.map.has(k)) return null;
    if (opts.onlyIf?.etagMatches && this.map.get(k)?.etag !== opts.onlyIf.etagMatches)
      return null;
    const data =
      typeof value === 'string'
        ? new TextEncoder().encode(value)
        : new Uint8Array(value);
    const etag = String(++this.sequence);
    this.map.set(k, { data, meta: opts.httpMetadata, etag });
    return { etag };
  }
  async delete(k) {
    this.map.delete(k);
  }
  async list({ prefix, limit = 1000, cursor }) {
    const keys = [...this.map.keys()].filter((key) => key.startsWith(prefix)).sort();
    const remaining = cursor ? keys.filter((key) => key > cursor) : keys;
    const selected = remaining.slice(0, limit);
    const truncated = remaining.length > selected.length;
    return {
      objects: selected.map((key) => ({ key })),
      truncated,
      ...(truncated ? { cursor: selected.at(-1) } : {}),
    };
  }
}
