import { Effect, Match, Option, Record } from 'effect';
import { createHtmlResponse } from 'remix/response/html';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioFailure } from '@/shared/model/errors';
import type { StoredAsset } from '@/shared/model/ports';

const FILE_EXTENSIONS: Record.ReadonlyRecord<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

const WEAK_ETAG_PREFIX = /^W\//u;

export const jsonResponse = (value: unknown, status = 200) => {
  return Response.json(value, {
    headers: { 'cache-control': 'no-store', 'content-type': 'application/json' },
    status,
  });
};

const contentSecurityPolicy = (nonce: string) => {
  return [
    "default-src 'none'",
    "img-src 'self'",
    `script-src 'nonce-${nonce}' 'self'`,
    `style-src 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join('; ');
};

export const privatePage = (body: Parameters<typeof createHtmlResponse>[0], { nonce, status = 200 }: { nonce: string; status?: number }) => {
  return createHtmlResponse(body, {
    headers: {
      'cache-control': 'private, no-store',
      'content-security-policy': contentSecurityPolicy(nonce),
      'content-type': 'text/html;charset=utf-8',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    },
    status,
  });
};

const fileExtension = (mime: string) => {
  return Option.getOrElse(Record.get(FILE_EXTENSIONS, mime), () => {
    return 'jpg';
  });
};

const responseBody = (asset: StoredAsset): BodyInit => {
  if (asset.body instanceof Uint8Array) {
    return new Uint8Array(asset.body).buffer;
  }
  return asset.body;
};

export const imageResponse = (asset: StoredAsset) => {
  return new Response(responseBody(asset), {
    headers: {
      'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="flux-composition.${fileExtension(asset.mime)}"`,
      'content-type': asset.mime,
      'x-content-type-options': 'nosniff',
    },
  });
};

const quotedEtag = (asset: StoredAsset) => {
  if (asset.etag === undefined || asset.etag === '') {
    return Option.none<string>();
  }
  return Option.some(`"${asset.etag}"`);
};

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

const matchesEtag = (conditional: null | string, etag: string) => {
  if (conditional === null) {
    return false;
  }
  return conditional.split(',').some((candidate) => {
    const tag = candidate.trim().replace(WEAK_ETAG_PREFIX, '');
    return tag === '*' || tag === etag;
  });
};

export const previewImageResponse = Effect.fnUntraced(function* (asset: StoredAsset, conditional: null | string) {
  const etag = quotedEtag(asset);
  const headers = previewHeaders(asset, etag);
  if (Option.isSome(etag) && matchesEtag(conditional, etag.value)) {
    if (!(asset.body instanceof Uint8Array)) {
      const stream = asset.body;
      yield* Effect.tryPromise(async () => {
        await stream.cancel();
      }).pipe(Effect.ignore);
    }
    return new Response(null, { headers, status: 304 });
  }
  return new Response(responseBody(asset), {
    headers: { ...headers, 'content-length': String(asset.size) },
  });
});

export const errorResponse = (error: InboundFailure | StudioFailure) => {
  return Match.value(error).pipe(
    Match.tag('AuthenticationError', (value) => {
      return jsonResponse({ error: value.message }, 401);
    }),
    Match.tag('BflError', (value) => {
      return jsonResponse({ error: value.message }, 502);
    }),
    Match.tag('CredentialConfigurationError', (value) => {
      return jsonResponse({ error: value.message }, 500);
    }),
    Match.tag('DownloadNotFoundError', 'MethodNotAllowedError', (value) => {
      return new Response(value.body, { status: value.httpStatus });
    }),
    Match.tag('ForbiddenError', (value) => {
      return jsonResponse({ error: value.message }, 403);
    }),
    Match.tag('NotFoundError', 'ResultUnavailableError', 'UnknownToolError', 'UnsupportedResourceError', (value) => {
      return jsonResponse({ error: value.message }, 404);
    }),
    Match.tag('OperationError', 'PreviewUnavailableError', (value) => {
      return jsonResponse({ error: value.message }, 503);
    }),
    Match.tag('ConnectionRequiredError', 'GenerationNotReadyError', 'StorageConflictError', (value) => {
      return jsonResponse({ error: value.message }, 409);
    }),
    Match.tag('AttachmentError', 'MissingReferenceError', 'ValidationError', (value) => {
      return jsonResponse({ error: value.message }, 400);
    }),
    Match.exhaustive,
  );
};
