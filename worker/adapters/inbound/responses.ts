import { createHtmlResponse } from 'remix/response/html';
import { Effect, Match } from 'effect';
import type { StudioFailure } from '../../application/errors.ts';
import type { InboundFailure } from './errors.ts';
import type { StoredAsset } from '../../application/ports.ts';
export function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
export function privatePage(
  body: Parameters<typeof createHtmlResponse>[0],
  { nonce, status = 200 }: { nonce: string; status?: number },
) {
  return createHtmlResponse(body, {
    status,
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': `default-src 'none'; img-src 'self'; script-src 'nonce-${nonce}' 'self'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'`,
    },
  });
}
const extension = (mime: string) =>
  mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
const body = (asset: StoredAsset): BodyInit =>
  asset.body instanceof Uint8Array ? asset.body.slice().buffer : asset.body;
export function imageResponse(asset: StoredAsset) {
  return new Response(body(asset), {
    headers: {
      'content-type': asset.mime,
      'content-disposition': `attachment; filename="flux-composition.${extension(asset.mime)}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
export function previewImageResponse(asset: StoredAsset, conditional: string | null) {
  return Effect.gen(function* () {
    const etag = asset.etag ? `"${asset.etag}"` : undefined;
    const headers = {
      'content-type': asset.mime,
      'cache-control': 'private, no-cache',
      'content-disposition': `inline; filename="flux-preview.${extension(asset.mime)}"`,
      'x-content-type-options': 'nosniff',
      ...(etag ? { etag } : {}),
    };
    if (
      etag &&
      conditional
        ?.split(',')
        .some((value) => ['*', etag].includes(value.trim().replace(/^W\//, '')))
    ) {
      if (!(asset.body instanceof Uint8Array)) {
        const stream = asset.body;
        yield* Effect.tryPromise(() => stream.cancel()).pipe(Effect.ignore);
      }
      return new Response(null, { status: 304, headers });
    }
    return new Response(body(asset), {
      headers: { ...headers, 'content-length': String(asset.size) },
    });
  });
}
export function errorResponse(error: StudioFailure | InboundFailure) {
  return Match.value(error).pipe(
    Match.tag('PreviewUnavailableError', (value) =>
      jsonResponse({ error: value.message }, 503),
    ),
    Match.tag(
      'MethodNotAllowedError',
      'DownloadNotFoundError',
      (value) => new Response(value.body, { status: value.httpStatus }),
    ),
    Match.tag('ForbiddenError', (value) => jsonResponse({ error: value.message }, 403)),
    Match.tag('AuthenticationError', (value) =>
      jsonResponse({ error: value.message }, 401),
    ),
    Match.tag(
      'NotFoundError',
      'ResultUnavailableError',
      'UnknownToolError',
      'UnsupportedResourceError',
      (value) => jsonResponse({ error: value.message }, 404),
    ),
    Match.tag(
      'StorageConflictError',
      'GenerationNotReadyError',
      'ConnectionRequiredError',
      (value) => jsonResponse({ error: value.message }, 409),
    ),
    Match.tag('BflError', (value) => jsonResponse({ error: value.message }, 502)),
    Match.tag('CredentialConfigurationError', (value) =>
      jsonResponse({ error: value.message }, 500),
    ),
    Match.tag('OperationError', (value) => jsonResponse({ error: value.message }, 503)),
    Match.tag('ValidationError', 'MissingReferenceError', 'AttachmentError', (value) =>
      jsonResponse({ error: value.message }, 400),
    ),
    Match.exhaustive,
  );
}
