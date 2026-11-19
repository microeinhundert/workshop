import { Effect, Option, Predicate, Record, Stream } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { ContentDisposition } from 'remix/headers';
import { createFileResponse, type FileResponseOptions } from 'remix/response/file';

import { presentText } from '@/shared/lib/text';
import { OperationError } from '@/shared/model/errors';
import type { StoredAsset } from '@/shared/model/ports';

/**
 * File extensions used in file names; any other image type is saved as `.jpg`.
 */
const FILE_EXTENSIONS: Record.ReadonlyRecord<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

/**
 * How a stored image is delivered: as an inline preview or an attachment download, under a base name and cache
 * policy.
 */
export interface FileDelivery {
  readonly baseName: string;
  readonly cacheControl: string;
  readonly disposition: 'attachment' | 'inline';
}

/**
 * The file extension for an image MIME type.
 */
const fileExtension = (mime: string) => {
  return Option.getOrElse(Record.get(FILE_EXTENSIONS, mime), () => {
    return 'jpg';
  });
};

/**
 * The whole stored body as a stream: the open storage stream itself, or the in-memory bytes.
 */
const bodyStream = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
    return Stream.toReadableStream(Stream.succeed(asset.body));
  }

  return asset.body;
};

/**
 * One byte range of the stored body, read from its buffered bytes.
 */
const rangeStream = (asset: StoredAsset, start?: number, end?: number) => {
  const bytes = Effect.map(asset.readBytes, (data) => {
    return data.subarray(start, end);
  });

  return Stream.toReadableStream(Stream.fromEffect(bytes));
};

/**
 * A stored image as the file Remix serves: its size and type from storage, its body streamed once, and byte ranges
 * read on demand. Storage keeps no modification time, so none is reported.
 */
const storedFile = (asset: StoredAsset, name: string) => {
  return {
    arrayBuffer: () => {
      return Effect.runPromise(
        Effect.map(asset.readBytes, (data) => {
          return new Uint8Array(data).buffer;
        }),
      );
    },
    lastModified: 0,
    name,
    size: asset.size,
    slice: (start?: number, end?: number) => {
      return {
        stream: () => {
          return rangeStream(asset, start, end);
        },
      };
    },
    stream: () => {
      return bodyStream(asset);
    },
    type: asset.mime,
  };
};

/**
 * The validator of a stored image: its storage ETag as a strong ETag, or none when storage reported none.
 */
const storedValidator = (asset: StoredAsset): FileResponseOptions<ReturnType<typeof storedFile>> => {
  return Option.match(presentText(asset.etag), {
    onNone: () => {
      return { etag: false };
    },
    onSome: (etag) => {
      return {
        digest: () => {
          return Effect.runPromise(Effect.succeed(etag));
        },
        etag: 'strong',
      };
    },
  });
};

/**
 * Cancels a storage stream the response did not send, such as for a 304, so its read is released.
 */
const releaseUnsentBody = (asset: StoredAsset, response: Response) => {
  if (response.body !== null || Predicate.isUint8Array(asset.body)) {
    return Effect.void;
  }

  const stream = asset.body;

  return Effect.tryPromise({
    catch: (cause) => {
      return OperationError.make({ cause, message: 'Studio could not release a stored image stream' });
    },
    try: () => {
      return stream.cancel();
    },
  }).pipe(Effect.ignore);
};

/**
 * Serves a stored image with full HTTP file semantics from Remix: the stored ETag as a strong validator, `304` for a
 * current copy, single byte ranges, `HEAD`, `nosniff` and the content disposition of its delivery.
 */
export const storedFileResponse = Effect.fnUntraced(function* (asset: StoredAsset, request: Request, delivery: FileDelivery) {
  const file = storedFile(asset, `${delivery.baseName}.${fileExtension(asset.mime)}`);

  const response = yield* Effect.promise(() => {
    return createFileResponse(file, request, { ...storedValidator(asset), cacheControl: delivery.cacheControl, lastModified: false });
  });

  yield* releaseUnsentBody(asset, response);
  const disposition = new ContentDisposition({ filename: file.name, type: delivery.disposition });

  return HttpServerResponse.toWeb(HttpServerResponse.setHeader(HttpServerResponse.raw(response), 'content-disposition', disposition.toString()));
});
