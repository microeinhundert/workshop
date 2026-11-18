import { Array, Effect, flow, Match, Option, Predicate, Record, String } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { createHtmlResponse } from 'remix/response/html';

import type { InboundFailure } from '@/app/http/errors';
import { encodeJson } from '@/shared/lib/json-text';
import { presentText } from '@/shared/lib/text';
import type { StudioFailure } from '@/shared/model/errors';
import type { StoredAsset } from '@/shared/model/ports';

/**
 * File extensions used in download names; any other image type is saved as `.jpg`.
 */
const FILE_EXTENSIONS: Record.ReadonlyRecord<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

/**
 * Weak validator prefix, ignored when comparing `If-None-Match` entries with a preview's strong ETag.
 */
const WEAK_ETAG_PREFIX = /^W\//u;

/**
 * Wraps JSON text in a response that intermediaries must not cache.
 * The body is a raw string, so the headers stay exactly the ones listed here.
 */
const jsonTextResponse = (text: string) => {
  return HttpServerResponse.raw(text, {
    headers: { 'cache-control': 'no-store', 'content-type': 'application/json' },
  });
};

/**
 * Serializes a JSON body that intermediaries must not cache, answered with status 200.
 */
export const jsonResponse = flow(encodeJson, jsonTextResponse);

/**
 * A JSON error body carrying the failure's message, answered with the given status.
 */
const jsonErrorResponse = (message: string, status: number) => {
  return HttpServerResponse.setStatus(jsonResponse({ error: message }), status);
};

/**
 * The page policy: only same-origin resources plus this response's nonce-tagged scripts and styles.
 */
const contentSecurityPolicy = (nonce: string) => {
  const directives = [
    "default-src 'none'",
    "img-src 'self'",
    `script-src 'nonce-${nonce}' 'self'`,
    `style-src 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ];

  return Array.join(directives, '; ');
};

/**
 * Wraps rendered HTML in the private, uncached and locked-down headers every Studio page uses.
 * Remix builds the streaming HTML response, which is passed through unchanged.
 */
export const privatePage = (body: Parameters<typeof createHtmlResponse>[0], { nonce, status = 200 }: { nonce: string; status?: number }) => {
  const page = createHtmlResponse(body, {
    headers: {
      'cache-control': 'private, no-store',
      'content-security-policy': contentSecurityPolicy(nonce),
      'content-type': 'text/html;charset=utf-8',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    },
    status,
  });

  return HttpServerResponse.raw(page, { status });
};

/**
 * The download file extension for an image MIME type.
 */
const fileExtension = (mime: string) => {
  return Option.getOrElse(Record.get(FILE_EXTENSIONS, mime), () => {
    return 'jpg';
  });
};

/**
 * Copies in-memory bytes into a standalone buffer and passes streams through unchanged.
 */
const responseBody = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
    return new Uint8Array(asset.body).buffer;
  }

  return asset.body;
};

/**
 * Sends the original image as an attachment download.
 */
export const imageResponse = (asset: StoredAsset) => {
  return HttpServerResponse.raw(responseBody(asset), {
    headers: {
      'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="flux-composition.${fileExtension(asset.mime)}"`,
      'content-type': asset.mime,
      'x-content-type-options': 'nosniff',
    },
  });
};

/**
 * The stored ETag in its quoted, strong HTTP form, when the asset has one.
 */
const quotedEtag = (asset: StoredAsset) => {
  return Option.map(presentText(asset.etag), (value) => {
    return `"${value}"`;
  });
};

/**
 * Inline preview headers; previews are revalidated on every view because they can be regenerated.
 */
const previewHeaders = (asset: StoredAsset, etag: Option.Option<string>) => {
  const headers = {
    'cache-control': 'private, no-cache',
    'content-disposition': `inline; filename="flux-preview.${fileExtension(asset.mime)}"`,
    'content-type': asset.mime,
    'x-content-type-options': 'nosniff',
  };

  if (Option.isNone(etag)) {
    return headers;
  }

  return { ...headers, etag: etag.value };
};

/**
 * Whether one `If-None-Match` entry names the current ETag, either directly or through `*`.
 */
const isMatchingEtag = (candidate: string, etag: string) => {
  const tag = String.replace(WEAK_ETAG_PREFIX, '')(String.trim(candidate));

  return tag === '*' || tag === etag;
};

/**
 * Whether an `If-None-Match` header names the current ETag in any of its comma-separated entries.
 */
const matchesEtag = (conditional: Option.Option<string>, etag: string) => {
  return Option.exists(conditional, (header) => {
    return Array.some(String.split(header, ','), (candidate) => {
      return isMatchingEtag(candidate, etag);
    });
  });
};

/**
 * Cancels an unread body stream so its storage read is released; in-memory bytes need no cleanup.
 */
const discardBody = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
    return Effect.void;
  }

  const stream = asset.body;

  return Effect.tryPromise(async () => {
    await stream.cancel();
  }).pipe(Effect.ignore);
};

/**
 * Serves a preview image, answering 304 and releasing the unread body stream when the client copy is current.
 */
export const previewImageResponse = Effect.fnUntraced(function* (asset: StoredAsset, conditional: Option.Option<string>) {
  const etag = quotedEtag(asset);
  const headers = previewHeaders(asset, etag);

  if (Option.isSome(etag) && matchesEtag(conditional, etag.value)) {
    yield* discardBody(asset);

    return HttpServerResponse.empty({ headers, status: 304 });
  }

  return HttpServerResponse.raw(responseBody(asset), {
    headers: { ...headers, 'content-length': `${asset.size}` },
  });
});

/**
 * A plain-text or empty response whose body is the error's own response text.
 */
const plainErrorResponse = (body: null | string, status: number) => {
  return HttpServerResponse.raw(body, { status });
};

/**
 * Tags of the failures answered with a JSON error body; the remaining failures carry their own plain-text
 * response.
 */
type JsonFailureTag = Exclude<(InboundFailure | StudioFailure)['_tag'], 'DownloadNotFoundError' | 'MethodNotAllowedError'>;

/**
 * HTTP status of every failure answered with a JSON error body. Listing every tag makes a new failure a
 * compile-time error until its status is chosen.
 */
const JSON_ERROR_STATUSES: Readonly<Record<JsonFailureTag, number>> = {
  AttachmentError: 400,
  AuthenticationError: 401,
  BflError: 502,
  ConnectionRequiredError: 409,
  CredentialConfigurationError: 500,
  ForbiddenError: 403,
  GenerationNotReadyError: 409,
  MissingReferenceError: 400,
  NotFoundError: 404,
  OperationError: 503,
  PreviewUnavailableError: 503,
  ResultUnavailableError: 404,
  StorageConflictError: 409,
  UnknownToolError: 404,
  UnsupportedResourceError: 404,
  ValidationError: 400,
};

/**
 * Maps every typed inbound and Studio failure to its HTTP status and body.
 */
export const errorResponse = (error: InboundFailure | StudioFailure) => {
  return Match.value(error).pipe(
    Match.tag('DownloadNotFoundError', 'MethodNotAllowedError', (value) => {
      return plainErrorResponse(value.body, value.httpStatus);
    }),
    Match.orElse((value) => {
      return jsonErrorResponse(value.message, JSON_ERROR_STATUSES[value._tag]);
    }),
  );
};
