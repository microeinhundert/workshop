import { Effect, Schema } from 'effect';

import type { ObjectBody } from '@/shared/api/object-bucket';
import { io } from '@/shared/lib/effects';
import { textOr } from '@/shared/lib/text';
import { OperationError } from '@/shared/model/errors';
import type { Operation, StoredAsset } from '@/shared/model/ports';

/**
 * MIME type reported for objects stored without a content type.
 */
const DEFAULT_MIME_TYPE = 'application/octet-stream';

/**
 * Whether an object body is a native byte stream that responses can pass through without buffering.
 */
const isReadableStream = Schema.is(Schema.instanceOf(ReadableStream<Uint8Array>));

/**
 * Buffers an object's whole body into bytes, for callers that need random access instead of a stream.
 */
const readBytes = Effect.fn('R2Asset.readBytes')(function* (object: ObjectBody) {
  const buffer = yield* io(async () => {
    return await object.arrayBuffer();
  });

  return new Uint8Array(buffer);
});

/**
 * Converts an R2 object into a stored asset, or null when the object does not exist.
 * The native body stream is validated and kept as-is, so responses can stream it without buffering.
 * Objects stored without a content type report {@link DEFAULT_MIME_TYPE}.
 */
export const asset = (object: null | ObjectBody): Operation<null | StoredAsset> => {
  return Effect.gen(function* () {
    if (object === null) {
      return null;
    }

    const { body } = object;

    if (!isReadableStream(body)) {
      return yield* OperationError.make({ message: 'Stored image body is not a readable stream' });
    }

    return {
      body,
      etag: object.etag,
      mime: textOr(object.httpMetadata?.contentType, DEFAULT_MIME_TYPE),
      readBytes: () => {
        return readBytes(object);
      },
      size: object.size,
    };
  });
};
