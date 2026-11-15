// Shared R2 stand-in for local development and regression tests.
export class MemoryBucket {
  map = new Map();
  async get(k, opts = {}) {
    const v = this.map.get(k);
    if (!v) return null;
    const selected = opts.range
      ? v.data.subarray(opts.range.offset, opts.range.offset + opts.range.length)
      : v.data;
    return {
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
    if (opts.onlyIf && this.map.has(k)) return null;
    const data =
      typeof value === 'string'
        ? new TextEncoder().encode(value)
        : new Uint8Array(value);
    this.map.set(k, { data, meta: opts.httpMetadata });
    return { etag: 'ok' };
  }
  async delete(k) {
    this.map.delete(k);
  }
  async list({ prefix }) {
    return {
      objects: [...this.map.keys()]
        .filter((k) => k.startsWith(prefix))
        .map((key) => ({ key })),
    };
  }
}
