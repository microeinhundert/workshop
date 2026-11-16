import { ForbiddenError, HttpResponseError } from './errors.js';

export function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export function htmlResponse(html, { cache = 'no-store', policy } = {}) {
  return new Response(html, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'cache-control': cache,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(policy ? { 'content-security-policy': policy } : {}),
    },
  });
}

export function privatePage(html, { nonce } = {}) {
  const policy = [
    "default-src 'none'",
    "img-src 'self'",
    "style-src 'unsafe-inline'",
    ...(nonce ? [`script-src 'nonce-${nonce}'`, "connect-src 'self'"] : []),
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join('; ');
  return htmlResponse(html, { cache: 'private, no-store', policy });
}

export function imageResponse(asset, { inline = false } = {}) {
  const extension =
    asset.mime === 'image/png' ? 'png' : asset.mime === 'image/webp' ? 'webp' : 'jpg';
  return new Response(asset.body, {
    headers: {
      'content-type': asset.mime,
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="flux-composition.${extension}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

export function errorResponse(error) {
  if (error instanceof HttpResponseError)
    return new Response(error.body, { status: error.httpStatus });
  return jsonResponse(
    { error: error?.message || 'Request failed' },
    error instanceof ForbiddenError ? 403 : 400,
  );
}
