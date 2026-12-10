import { Effect, Number, Option, Schema } from 'effect';

import type { ObjectBody, ObjectMetadata, ObjectRange } from '#src/shared/api/object-bucket.ts';
import { cancelStream } from '#src/shared/lib/cancelled-stream.ts';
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
 * The failure of a body whose length is not the size its object reports.
 */
const lengthMismatch = () => {
  return OperationError.make({
    message: 'Stored image body does not match its size',
  });
};

/**
 * Copies the chunks `reader` yields into `bytes` from `offset` on, until the body ends, and answers `bytes` once they
 * fill it exactly.
 */
const fillFrom = (reader: ReadableStreamDefaultReader<Uint8Array>, bytes: Uint8Array, offset: number): Operation<Uint8Array> => {
  return Effect.flatMap(
    io(() => {
      return reader.read();
    }),
    ({ done, value }) => {
      if (done) {
        if (offset !== bytes.length) {
          return Effect.fail(lengthMismatch());
        }

        return Effect.succeed(bytes);
      }

      if (offset + value.length > bytes.length) {
        return Effect.fail(lengthMismatch());
      }

      return Effect.sync(() => {
        bytes.set(value, offset);
      }).pipe(
        Effect.andThen(() => {
          return fillFrom(reader, bytes, offset + value.length);
        }),
      );
    },
  );
};

/**
 * Buffers a body of `size` bytes, a whole object or the range of it a read returned, into one allocation of that size,
 * for callers that need random access instead of a stream. An interruption cancels the reader without waiting for the
 * cancel to settle, so a read that is abandoned stops pulling from storage and never holds its caller past the bound
 * that ended it.
 */
const readBytes = (body: ReadableStream<Uint8Array>, size: number) => {
  return Effect.acquireUseRelease(
    Effect.sync(() => {
      return body.getReader();
    }),
    (reader) => {
      return fillFrom(reader, new Uint8Array(size), 0);
    },
    cancelStream,
  );
};

/**
 * Length of the body a read returns: the bytes of its range, cut at the object's end, or the whole object. R2 reports
 * the whole object's size on a ranged read too.
 */
const bodyLength = (object: ObjectMetadata, range: ObjectRange | undefined) => {
  return Option.match(Option.fromUndefinedOr(range), {
    onNone: () => {
      return object.size;
    },
    onSome: ({ length, offset }) => {
      return Number.clamp(object.size - offset, {
        maximum: length,
        minimum: 0,
      });
    },
  });
};

/**
 * Converts an existing R2 object into a stored asset with its {@link assetMetadata} and version tag.
 * The native body stream is validated and kept as-is, so responses can stream it without buffering.
 */
const storedAsset = Effect.fnUntraced(function* (object: ObjectBody, range: ObjectRange | undefined) {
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
    readBytes: readBytes(body, bodyLength(object, range)),
  };
});

/**
 * Converts an R2 object, read whole or in the given range, into a stored asset, or none when the object does not exist.
 */
export const asset = (object: Option.Option<ObjectBody>, range?: ObjectRange): Operation<Option.Option<StoredAsset>> => {
  return Effect.transposeOption(
    Option.map(object, (found) => {
      return storedAsset(found, range);
    }),
  );
};
