export function asset(object) {
  return object
    ? {
        mime: object.httpMetadata.contentType,
        etag: object.etag,
        size: object.size,
        body: object.body,
        readBytes: async () => new Uint8Array(await object.arrayBuffer()),
      }
    : null;
}
