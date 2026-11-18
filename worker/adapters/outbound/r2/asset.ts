import { Effect } from 'effect';
import { io } from '../../../application/effects.ts';
import type { StoredAsset } from '../../../application/ports.ts';
export function asset(object: R2ObjectBody | null): StoredAsset | null {
  return object
    ? {
        mime: object.httpMetadata?.contentType || 'application/octet-stream',
        etag: object.etag,
        size: object.size,
        body: object.body,
        readBytes: () =>
          io(() => object.arrayBuffer()).pipe(
            Effect.map((bytes) => new Uint8Array(bytes)),
          ),
      }
    : null;
}
