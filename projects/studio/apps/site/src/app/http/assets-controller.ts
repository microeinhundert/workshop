import { Effect, Function, Layer, Option, Record } from 'effect';
import { HttpRouter, HttpServerResponse } from 'effect/http';

import { PUBLIC_IMMUTABLE, UNCACHED } from '#src/app/http/cache-policies.ts';
import { requestUrl } from '#src/app/http/chatgpt-identity.ts';
import { contentTypeOfName } from '#src/app/http/content-types.ts';
import { notFoundResponse } from '#src/app/http/error-responses.ts';
import { BrowserAssets } from '#src/app/http/frontend-assets.ts';
import { optionalHeader } from '#src/app/http/optional-header.ts';
import { nonEmptySearchParam } from '#src/app/http/search-params.ts';
import { studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { AssetRoute } from '#src/shared/model/routes/server-route.ts';

/**
 * The name of the router's wildcard parameter, which holds the file name of a built file.
 */
const WILDCARD = '*';

/**
 * Built browser code as a response of the media type its name implies, with its length, `nosniff` and the given cache
 * policy (a `Cache-Control` value); a `HEAD` request gets the same headers without the body. Built files carry no
 * validators.
 */
const assetResponse = (name: string, source: string, cacheControl: string) => {
  const body = new TextEncoder().encode(source);

  return HttpServerResponse.uint8Array(body, {
    headers: {
      'cache-control': cacheControl,
      'content-length': `${body.byteLength}`,
      'x-content-type-options': 'nosniff',
      ...optionalHeader('content-type', contentTypeOfName(name)),
    },
  });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly; only
 * versioned requests may be cached, and then forever. The URL of a request the Workers runtime hands over is always
 * valid, so a URL that is not is a defect of the platform.
 */
const serveScript = Effect.gen(function* () {
  const browserAssets = yield* BrowserAssets;
  const url = yield* Effect.orDie(requestUrl);
  const version = nonEmptySearchParam(url, 'v');

  if (Option.isNone(version)) {
    return assetResponse(AssetRoute.printPath(AssetRoute.Hydrate()), browserAssets.hydrate, UNCACHED);
  }

  if (version.value !== browserAssets.version) {
    return notFoundResponse();
  }

  return assetResponse(AssetRoute.printPath(AssetRoute.Hydrate()), browserAssets.hydrate, PUBLIC_IMMUTABLE);
});

/**
 * Serves a content-hashed shared chunk or the stylesheet by its file name, forever cacheable.
 */
const serveBuiltFile = Effect.gen(function* () {
  const browserAssets = yield* BrowserAssets;
  const params = yield* HttpRouter.params;
  const name = Record.get(params, WILDCARD).pipe(Option.flatMapNullishOr(Function.identity), Option.getOrElse(Function.constant('')));

  return Option.match(Record.get(browserAssets.files, name), {
    onNone: notFoundResponse,
    onSome: (source) => {
      return assetResponse(name, source, PUBLIC_IMMUTABLE);
    },
  });
});

/**
 * The routes of the browser scripts and the stylesheet, which need no signed-in user.
 */
export const assetRoutes = Layer.mergeAll(studioRoute(studioEndpoints.assets.file, serveBuiltFile), studioRoute(studioEndpoints.assets.hydrate, serveScript));
