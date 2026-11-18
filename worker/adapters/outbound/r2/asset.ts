import type { R2ObjectBody } from '@cloudflare/workers-types';
import { Effect } from 'effect';
import { io } from '../../../application/effects.ts';
import { OperationError } from '../../../application/errors.ts';
import type { Operation, StoredAsset } from '../../../application/ports.ts';

/** Validate the platform boundary while retaining the original native byte stream. */
export function asset(object: R2ObjectBody | null): Operation<StoredAsset | null> {
  return Effect.gen(function* () {
    if (!object) return null;
    const body = object.body;
    if (!(body instanceof ReadableStream))
      return yield* Effect.fail(
        new OperationError('Stored image body is not a readable stream'),
      );
    return {
      mime: object.httpMetadata?.contentType || 'application/octet-stream',
      etag: object.etag,
      size: object.size,
      body,
      readBytes: () =>
        io(() => object.arrayBuffer()).pipe(
          Effect.map((bytes) => new Uint8Array(bytes)),
        ),
    };
  });
}
