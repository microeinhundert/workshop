import { type Context, Effect, Function, Option, Predicate, Stream } from 'effect';
import { HttpServerResponse, Mime } from 'effect/http';
import { CacheControl, type CacheControlInit, ContentDisposition } from 'remix/headers';
import { createFileResponse, type FileResponseOptions } from 'remix/response/file';

import { presentText } from '#src/shared/lib/present-text.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * How a stored image is delivered: as an inline preview or an attachment download, under a base name and cache
 * policy.
 */
export interface FileDelivery {
  readonly baseName: string;
  readonly cacheControl: CacheControlInit;
  readonly disposition: 'attachment' | 'inline';
}

/**
 * The file extension for an image MIME type; an unknown type is saved as `.jpg`.
 */
const fileExtension = (mime: string) => {
  return Option.getOrElse(Mime.getExtension(mime), Function.constant('jpg'));
};

/**
 * The services of the fiber answering a request. Remix reads a file through Promise and stream callbacks, which run
 * on these services (scheduler, loggers, error reporters) rather than outside the application runtime.
 */
type RequestFiberServices = Context.Context<never>;

/**
 * The whole stored body as a stream: the open storage stream itself, or the in-memory bytes.
 */
const bodyStream = (asset: StoredAsset, services: RequestFiberServices) => {
  if (Predicate.isUint8Array(asset.body)) {
    return Stream.toReadableStreamWith(Stream.succeed(asset.body), services);
  }

  return asset.body;
};

/**
 * The buffered bytes of the stored body between two offsets, or all of them when neither is given.
 */
const storedBytes = (asset: StoredAsset, start?: number, end?: number) => {
  return Effect.map(asset.readBytes, (data) => {
    return data.subarray(start, end);
  });
};

/**
 * The file a stored image is served as, in the members Remix reads to answer a file request.
 */
interface StoredImageFile {
  readonly arrayBuffer: () => Promise<ArrayBuffer>;
  readonly lastModified: number;
  readonly name: string;
  readonly size: number;
  readonly slice: (
    start?: number,
    end?: number,
  ) => {
    readonly stream: () => ReadableStream<Uint8Array>;
  };
  readonly stream: () => ReadableStream<Uint8Array>;
  readonly type: string;
}

/**
 * A stored image as the file Remix serves: its size and type from storage, its body streamed once, and byte ranges
 * read on demand. Storage keeps no modification time, so none is reported.
 */
const storedFile = (asset: StoredAsset, name: string, services: RequestFiberServices): StoredImageFile => {
  const runPromise = Effect.runPromiseWith(services);

  return {
    arrayBuffer: () => {
      return runPromise(
        Effect.map(storedBytes(asset), (data) => {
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
          return Stream.toReadableStreamWith(Stream.fromEffect(storedBytes(asset, start, end)), services);
        },
      };
    },
    stream: () => {
      return bodyStream(asset, services);
    },
    type: asset.mime,
  };
};

/**
 * The validator of a stored image: its storage ETag as a strong ETag, or none when storage reported none.
 */
const storedValidator = (asset: StoredAsset): FileResponseOptions<StoredImageFile> => {
  return Option.match(presentText(asset.etag), {
    onNone: () => {
      return {
        etag: false,
      };
    },
    onSome: (etag) => {
      return {
        digest: () => {
          return Promise.resolve(etag);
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
  if (Predicate.isNotNull(response.body) || Predicate.isUint8Array(asset.body)) {
    return Effect.void;
  }

  const stream = asset.body;

  return Effect.tryPromise({
    catch: (cause) => {
      return OperationError.make({
        cause,
        message: 'Studio could not release a stored image stream',
      });
    },
    try: () => {
      return stream.cancel();
    },
  }).pipe(Effect.ignore);
};

/**
 * Serves a stored image with full HTTP file semantics from Remix, reading it on the calling fiber's services: the stored ETag as a strong validator, `304` for a
 * current copy, single byte ranges, `HEAD`, `nosniff` and the content disposition of its delivery.
 */
export const storedFileResponse = Effect.fnUntraced(function* (asset: StoredAsset, request: Request, delivery: FileDelivery) {
  const services = yield* Effect.context();
  const file = storedFile(asset, `${delivery.baseName}.${fileExtension(asset.mime)}`, services);

  const response = yield* Effect.tryPromise({
    catch: (cause) => {
      return OperationError.make({
        cause,
        message: 'Studio could not serve a stored image',
      });
    },
    try: () => {
      return createFileResponse(file, request, {
        ...storedValidator(asset),
        cacheControl: new CacheControl(delivery.cacheControl).toString(),
        lastModified: false,
      });
    },
  });

  yield* releaseUnsentBody(asset, response);

  const disposition = new ContentDisposition({
    filename: file.name,
    type: delivery.disposition,
  });

  return HttpServerResponse.toWeb(HttpServerResponse.setHeader(HttpServerResponse.raw(response), 'content-disposition', disposition.toString()));
});
