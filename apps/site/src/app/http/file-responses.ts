import { Effect, Function, Option, Predicate } from 'effect';
import { type HttpServerRequest, HttpServerResponse, Mime } from 'effect/http';

import { contentTypeOf, isCompressible, PLAIN_TEXT } from '#src/app/http/content-types.ts';
import { answerFileRequest, FILE_ANSWER } from '#src/app/http/file-conditions.ts';
import { optionalHeader } from '#src/app/http/optional-header.ts';
import { presentText } from '#src/shared/lib/present-text.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * How a stored image is delivered: as an inline preview or an attachment download, under a base name and cache
 * policy (a `Cache-Control` value), with the headers of its own, such as the credit of its scene, that every answer
 * carries.
 */
export interface FileDelivery {
  readonly baseName: string;
  readonly cacheControl: string;
  readonly disposition: 'attachment' | 'inline';
  readonly headers?: {
    readonly [header: string]: string;
  };
}

/**
 * The file extension for an image MIME type; an unknown type is saved as `.jpg`.
 */
const fileExtension = (mime: string) => {
  return Option.getOrElse(Mime.getExtension(mime), Function.constant('jpg'));
};

/**
 * The bytes of the stored body between two offsets (the end excluded), read on the calling fiber.
 */
const storedBytes = (asset: StoredAsset, start: number, end: number) => {
  return Effect.map(asset.readBytes, (data) => {
    return data.subarray(start, end);
  });
};

/**
 * The headers of every answer: the content type is never sniffed, and the file is named for saving.
 */
const fileHeaders = (name: string, delivery: FileDelivery) => {
  return {
    ...delivery.headers,
    'content-disposition': `${delivery.disposition}; filename=${name}`,
    'x-content-type-options': 'nosniff',
  };
};

/**
 * Cancels a storage stream the response does not send, such as for a 304 or a range, so its read is released.
 */
const releaseUnsentBody = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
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
 * The whole stored body as a response body: the open storage stream itself, or the in-memory bytes.
 */
const wholeBody = (asset: StoredAsset, headers: { readonly [key: string]: string }) => {
  if (Predicate.isUint8Array(asset.body)) {
    return HttpServerResponse.uint8Array(asset.body, {
      headers,
    });
  }

  return HttpServerResponse.raw(asset.body, {
    headers,
  });
};

/**
 * What a stored image's answers are made of: its asset, the headers its answers share and whether the request only asks
 * for the headers.
 */
interface FileFacts {
  readonly asset: StoredAsset;
  readonly baseHeaders: {
    readonly [key: string]: string;
  };
  readonly isHead: boolean;
  readonly representationHeaders: {
    readonly [key: string]: string;
  };
  readonly validatorHeaders: {
    readonly [key: string]: string;
  };
}

/**
 * The whole file: its representation headers and its length, with the stored body unless only the headers are asked
 * for.
 */
const fullResponse = ({ asset, isHead, representationHeaders }: FileFacts) => {
  const headers = {
    ...representationHeaders,
    'content-length': `${asset.size}`,
  };

  if (isHead) {
    return Effect.as(
      releaseUnsentBody(asset),
      HttpServerResponse.empty({
        headers,
        status: 200,
      }),
    );
  }

  return Effect.succeed(wholeBody(asset, headers));
};

/**
 * One byte range of the file, both ends included, read from storage.
 */
const partialResponse = ({ asset, representationHeaders }: FileFacts, start: number, end: number) => {
  const headers = {
    ...representationHeaders,
    'content-length': `${end - start + 1}`,
    'content-range': `bytes ${start}-${end}/${asset.size}`,
  };

  return Effect.map(storedBytes(asset, start, end + 1), (bytes) => {
    return HttpServerResponse.uint8Array(bytes, {
      headers,
      status: 206,
    });
  });
};

/**
 * A refusal with a plain-text reason, the stored body released.
 */
const refusal = ({ asset }: FileFacts, response: HttpServerResponse.Options.WithContentType, reason: string) => {
  return Effect.as(
    releaseUnsentBody(asset),
    HttpServerResponse.text(reason, {
      ...response,
      contentType: PLAIN_TEXT,
    }),
  );
};

/**
 * A `304`: the copy the client holds is current, so the answer has the validators and no body.
 */
const notModified = ({ asset, validatorHeaders }: FileFacts) => {
  return Effect.as(
    releaseUnsentBody(asset),
    HttpServerResponse.empty({
      headers: validatorHeaders,
      status: 304,
    }),
  );
};

/**
 * A `400` for a `Range` header that is malformed.
 */
const badRange = (facts: FileFacts) => {
  return refusal(
    facts,
    {
      headers: facts.baseHeaders,
      status: 400,
    },
    'Bad Request',
  );
};

/**
 * A `412` for an `If-Match` that does not name the file.
 */
const preconditionFailed = (facts: FileFacts) => {
  return refusal(
    facts,
    {
      headers: facts.validatorHeaders,
      status: 412,
    },
    'Precondition Failed',
  );
};

/**
 * A `416` for a range, or a set of ranges, the file cannot serve; it names the size of the file.
 */
const rangeNotSatisfiable = (facts: FileFacts) => {
  return refusal(
    facts,
    {
      headers: {
        ...facts.baseHeaders,
        'content-range': `bytes */${facts.asset.size}`,
      },
      status: 416,
    },
    'Range Not Satisfiable',
  );
};

/**
 * The response to each way a stored file's request is answered.
 */
const respondTo = (facts: FileFacts) => {
  return FILE_ANSWER.$match({
    BadRange: () => {
      return badRange(facts);
    },
    Full: () => {
      return fullResponse(facts);
    },
    NotModified: () => {
      return notModified(facts);
    },
    Partial: ({ end, start }) => {
      return partialResponse(facts, start, end);
    },
    PreconditionFailed: () => {
      return preconditionFailed(facts);
    },
    RangeNotSatisfiable: () => {
      return rangeNotSatisfiable(facts);
    },
  });
};

/**
 * The strong ETag of a stored image: its storage ETag quoted, none when storage reported none.
 */
const strongEtag = (asset: StoredAsset) => {
  return Option.map(presentText(asset.etag), (tag) => {
    return `"${tag}"`;
  });
};

/**
 * Whether an image is served in byte ranges: the images that caches do not compress are.
 */
const isRangeable = (asset: StoredAsset) => {
  return !isCompressible(asset.mime);
};

/**
 * What the answers to a request for a stored image are made of: the headers they share, those of its validators and
 * those of its representation.
 */
const fileFacts = (asset: StoredAsset, request: HttpServerRequest.HttpServerRequest, delivery: FileDelivery): FileFacts => {
  const etag = strongEtag(asset);
  const baseHeaders = fileHeaders(`${delivery.baseName}.${fileExtension(asset.mime)}`, delivery);

  const validatorHeaders = {
    ...baseHeaders,
    ...optionalHeader('etag', etag),
    ...optionalHeader('accept-ranges', Option.liftPredicate('bytes', Function.constant(isRangeable(asset)))),
  };

  return {
    asset,
    baseHeaders,
    isHead: request.method === 'HEAD',
    representationHeaders: {
      ...validatorHeaders,
      'cache-control': delivery.cacheControl,
      'content-type': contentTypeOf(asset.mime),
    },
    validatorHeaders,
  };
};

/**
 * Serves a stored image with full HTTP file semantics, reading it on the calling fiber's services: the stored ETag as a
 * strong validator, `412` and `304` for the preconditions of a request, single byte ranges (`206`, or `416` for a range
 * the file cannot serve), `HEAD`, `nosniff` and the content disposition of its delivery.
 */
export const storedFileResponse = (asset: StoredAsset, request: HttpServerRequest.HttpServerRequest, delivery: FileDelivery) => {
  const facts = fileFacts(asset, request, delivery);

  const answer = answerFileRequest({
    acceptsRanges: isRangeable(asset),
    etag: strongEtag(asset),
    headers: request.headers,
    method: request.method,
    size: asset.size,
  });

  return respondTo(facts)(answer);
};
