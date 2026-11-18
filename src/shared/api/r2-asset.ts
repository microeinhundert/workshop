import type { R2ObjectBody } from '@cloudflare/workers-types';
import { Effect } from 'effect';

import { io } from '@/shared/lib/effects';
import { OperationError } from '@/shared/model/errors';
import type { Operation, StoredAsset } from '@/shared/model/ports';

/**
 * MIME type reported for objects stored without a content type.
 */
const DEFAULT_MIME_TYPE = 'application/octet-stream';

/**
 * The stored content type of an object, or {@link DEFAULT_MIME_TYPE} when it is missing or empty.
 */
const mimeTypeOf = (object: R2ObjectBody) => {
  const contentType = object.httpMetadata?.contentType;

  if (contentType === undefined || contentType === '') {
    return DEFAULT_MIME_TYPE;
  }

  return contentType;
};

/**
 * Buffers an object's whole body into bytes, for callers that need random access instead of a stream.
 */
const readBytes = Effect.fn('R2Asset.readBytes')(function* (object: R2ObjectBody) {
  const buffer = yield* io(async () => {
    return await object.arrayBuffer();
  });

  return new Uint8Array(buffer);
});

/**
 * Converts an R2 object into a stored asset, or null when the object does not exist.
 * The native body stream is validated and kept as-is, so responses can stream it without buffering.
 */
export const asset = (object: null | R2ObjectBody): Operation<null | StoredAsset> => {
  return Effect.gen(function* () {
    if (object === null) {
      return null;
    }

    const { body } = object;

    if (!(body instanceof ReadableStream)) {
      return yield* new OperationError('Stored image body is not a readable stream');
    }

    return {
      body,
      etag: object.etag,
      mime: mimeTypeOf(object),
      readBytes: () => {
        return readBytes(object);
      },
      size: object.size,
    };
  });
};
