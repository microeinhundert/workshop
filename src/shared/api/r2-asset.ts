import type { R2ObjectBody } from '@cloudflare/workers-types';
import { Effect } from 'effect';

import { io } from '@/shared/lib/effects';
import { OperationError } from '@/shared/model/errors';
import type { Operation, StoredAsset } from '@/shared/model/ports';

const DEFAULT_MIME_TYPE = 'application/octet-stream';

const mimeTypeOf = (object: R2ObjectBody) => {
  const contentType = object.httpMetadata?.contentType;
  if (contentType === undefined || contentType === '') {
    return DEFAULT_MIME_TYPE;
  }
  return contentType;
};

const readBytes = Effect.fn('R2Asset.readBytes')(function* (object: R2ObjectBody) {
  const buffer = yield* io(async () => {
    return await object.arrayBuffer();
  });
  return new Uint8Array(buffer);
});

/** Validate the platform boundary while retaining the original native byte stream. */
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
