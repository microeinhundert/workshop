import { Bytes, Effect, Function, Option, Schema, Stream } from 'effect';

import type { ObjectBody, ObjectMetadata } from '#src/shared/api/object-bucket.ts';
import { textOr } from '#src/shared/lib/present-text.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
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
 * Buffers an object's whole body into bytes, for callers that need random access instead of a stream. The body is read
 * through a reader that an interruption cancels, so a read that is abandoned stops pulling from storage.
 */
const readBytes = (body: ReadableStream<Uint8Array>) => {
  return Stream.fromReadableStream({
    evaluate: Function.constant(body),
    onError: failure,
  }).pipe(Stream.runCollect, Effect.map(Bytes.concat), Effect.withSpan('R2Asset.readBytes'));
};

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
    readBytes: readBytes(body),
  };
});

/**
 * Converts an R2 object into a stored asset, or none when the object does not exist.
 */
export const asset = (object: Option.Option<ObjectBody>): Operation<Option.Option<StoredAsset>> => {
  return Effect.transposeOption(Option.map(object, storedAsset));
};
