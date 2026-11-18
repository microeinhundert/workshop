import { Effect, Match } from 'effect';
import { createHtmlResponse } from 'remix/response/html';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioFailure } from '@/shared/model/errors';
import type { StoredAsset } from '@/shared/model/ports';

export function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    status,
  });
}

export function privatePage(body: Parameters<typeof createHtmlResponse>[0], { nonce, status = 200 }: { nonce: string; status?: number }) {
  return createHtmlResponse(body, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': `default-src 'none'; img-src 'self'; script-src 'nonce-${nonce}' 'self'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'`,
    },
    status,
  });
}

const extension = (mime: string) => {
  return mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
};

const body = (asset: StoredAsset): BodyInit => {
  return asset.body instanceof Uint8Array ? asset.body.slice().buffer : asset.body;
};

export function imageResponse(asset: StoredAsset) {
  return new Response(body(asset), {
    headers: {
      'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="flux-composition.${extension(asset.mime)}"`,
      'content-type': asset.mime,
      'x-content-type-options': 'nosniff',
    },
  });
}

export function previewImageResponse(asset: StoredAsset, conditional: null | string) {
  return Effect.gen(function* () {
    const etag = asset.etag ? `"${asset.etag}"` : undefined;
    const headers = {
      'cache-control': 'private, no-cache',
      'content-disposition': `inline; filename="flux-preview.${extension(asset.mime)}"`,
      'content-type': asset.mime,
      'x-content-type-options': 'nosniff',
      ...(etag ? { etag } : {}),
    };
    if (
      etag &&
      conditional?.split(',').some((value) => {
        return ['*', etag].includes(value.trim().replace(/^W\//, ''));
      })
    ) {
      if (!(asset.body instanceof Uint8Array)) {
        const stream = asset.body;
        yield* Effect.tryPromise(async () => {
          return stream.cancel();
        }).pipe(Effect.ignore);
      }
      return new Response(null, { headers, status: 304 });
    }
    return new Response(body(asset), {
      headers: { ...headers, 'content-length': String(asset.size) },
    });
  });
}

export function errorResponse(error: InboundFailure | StudioFailure) {
  return Match.value(error).pipe(
    Match.tag('PreviewUnavailableError', (value) => {
      return jsonResponse({ error: value.message }, 503);
    }),
    Match.tag('MethodNotAllowedError', 'DownloadNotFoundError', (value) => {
      return new Response(value.body, { status: value.httpStatus });
    }),
    Match.tag('ForbiddenError', (value) => {
      return jsonResponse({ error: value.message }, 403);
    }),
    Match.tag('AuthenticationError', (value) => {
      return jsonResponse({ error: value.message }, 401);
    }),
    Match.tag('NotFoundError', 'ResultUnavailableError', 'UnknownToolError', 'UnsupportedResourceError', (value) => {
      return jsonResponse({ error: value.message }, 404);
    }),
    Match.tag('StorageConflictError', 'GenerationNotReadyError', 'ConnectionRequiredError', (value) => {
      return jsonResponse({ error: value.message }, 409);
    }),
    Match.tag('BflError', (value) => {
      return jsonResponse({ error: value.message }, 502);
    }),
    Match.tag('CredentialConfigurationError', (value) => {
      return jsonResponse({ error: value.message }, 500);
    }),
    Match.tag('OperationError', (value) => {
      return jsonResponse({ error: value.message }, 503);
    }),
    Match.tag('ValidationError', 'MissingReferenceError', 'AttachmentError', (value) => {
      return jsonResponse({ error: value.message }, 400);
    }),
    Match.exhaustive,
  );
}
