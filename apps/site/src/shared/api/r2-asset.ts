import { Effect, Option, Schema } from 'effect';

import type { ObjectBody, ObjectMetadata } from '#src/shared/api/object-bucket.ts';
import { textOr } from '#src/shared/lib/present-text.ts';
import { io } from '#src/shared/lib/studio-io.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { AssetMetadata, StoredAsset } from '#src/shared/model/stored-asset.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * MIME type reported for objects stored without a content type.
 */
const DEFAULT_MIME_TYPE = 'application/octet-stream';

/**
 * Size and type of a stored object: R2 keeps the type in its HTTP metadata, which the asset reports as `mime`, and
 * objects stored without a content type report {@link DEFAULT_MIME_TYPE}.
 */
export const assetMetadata = (object: ObjectMetadata): AssetMetadata => {
  return {
    mime: textOr(object.httpMetadata?.contentType, DEFAULT_MIME_TYPE),
    size: object.size,
  };
};

/**
 * Whether an object body is a native byte stream that responses can pass through without buffering.
 */
const isReadableStream = Schema.is(Schema.instanceOf(ReadableStream<Uint8Array>));

/**
 * Buffers an object's whole body into bytes, for callers that need random access instead of a stream.
 */
const readBytes = Effect.fn('R2Asset.readBytes')(function* (object: ObjectBody) {
  const buffer = yield* io(() => {
    return object.arrayBuffer();
  });

  return new Uint8Array(buffer);
});

/**
 * Converts an existing R2 object into a stored asset with its {@link assetMetadata} and version tag.
 * The native body stream is validated and kept as-is, so responses can stream it without buffering.
 */
const storedAsset = Effect.fnUntraced(function* (object: ObjectBody) {
  const { body } = object;

  if (!isReadableStream(body)) {
    return yield* OperationError.make({
      message: 'Stored image body is not a readable stream',
    });
  }

  return {
    ...assetMetadata(object),
    body,
    etag: object.etag,
    readBytes: readBytes(object),
  };
});

/**
 * Converts an R2 object into a stored asset, or none when the object does not exist.
 */
export const asset = (object: Option.Option<ObjectBody>): Operation<Option.Option<StoredAsset>> => {
  return Effect.transposeOption(Option.map(object, storedAsset));
};
