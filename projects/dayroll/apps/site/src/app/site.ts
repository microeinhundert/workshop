import { Array, Function, Effect, Predicate, Result, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { Url } from 'effect/http';

import application from '#dist/browser/browser.js?raw';
import { respond } from '#src/app/protocol.ts';
import template from '#src/app/sheet.html?raw';
import type { Database } from '#src/features/profiles/api/database.ts';

import style from '#src/app/sheet.css?raw';

/**
 * Inline the browser bundle so the MCP document needs no additional network access.
 */
const styled = Array.join(String.split(template, 'STYLESHEET'), style);

/**
 * Insert the script literally, including any dollar signs in the bundled code.
 */
const html = Array.join(String.split(styled, 'APPLICATION'), application);

/**
 * Sites authenticates the visitor and supplies a stable identity scoped to this Site.
 */
interface Bindings {
  readonly DB: Database;
}

/**
 * Authenticate before consuming the request body.
 */
const handleMcp = Effect.fnUntraced(function* (request: Request, bindings: Bindings) {
  const owner = request.headers.get('oai-authenticated-user-id');

  if (Predicate.isNull(owner) || String.isEmpty(owner)) {
    return new Response(null, {
      status: 401,
    });
  }

  const body = yield* Effect.tryPromise({
    catch: Function.constant('Unreadable request'),
    try: () => {
      return request.text();
    },
  }).pipe(Effect.result);

  if (Result.isFailure(body)) {
    return new Response(null, {
      status: 400,
    });
  }

  return yield* respond(
    {
      database: bindings.DB,
      owner,
    },
    body.success,
    html,
  );
});

/**
 * Keep private data behind authenticated MCP requests.
 */
const fetchRequest = Effect.fnUntraced(function* (request: Request, bindings: Bindings) {
  const url = Url.fromString(request.url);

  if (Result.isFailure(url)) {
    return new Response(null, {
      status: 400,
    });
  }

  const { pathname } = url.success;

  if (pathname === '/' && request.method === 'GET') {
    return new Response(html, {
      headers: {
        'content-type': 'text/html;charset=utf-8',
        'referrer-policy': 'no-referrer',
      },
    });
  }

  if (pathname !== '/mcp' || request.method !== 'POST') {
    return new Response(null, {
      status: 404,
    });
  }

  return yield* handleMcp(request, bindings);
});

/**
 * The Sites runtime invokes this default Worker export once per request.
 */
const worker = {
  fetch(request: Request, bindings: Bindings) {
    return fetchRequest(request, bindings).pipe(Effect.provide(SecureRandom.layerWebCrypto), Effect.runPromise);
  },
};

export default worker;
