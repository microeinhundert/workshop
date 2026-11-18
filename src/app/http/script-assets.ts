import { Array, Option, Record, Result, String } from 'effect';
import { HttpServerResponse, Url, UrlParams } from 'effect/http';
import { createAction } from 'remix/router';

import { studioRoutes } from '@/shared/ui/routes';

/**
 * The built browser bundle: boot and Studio scripts, code-split chunks by file name, per-page styles and
 * the deployed version that versioned script URLs must name.
 */
export interface FrontendAssets {
  readonly boot: string;
  readonly chunks: Record<string, string>;
  readonly script: string;
  readonly styles: Record<'connection' | 'gallery' | 'group' | 'result' | 'shared', string>;
  readonly version: string;
}

/**
 * Cache policy of versioned scripts, whose URL changes whenever their content does.
 */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

/**
 * A query parameter's first value, treating an empty value like an absent one.
 */
export const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(UrlParams.getFirst(Url.urlParams(url), name), String.isNonEmpty);
};

/**
 * The URL of a native request, or nothing in the impossible case that the runtime handed over an invalid one.
 */
export const requestUrl = (request: Request) => {
  return Result.getSuccess(Url.fromString(request.url));
};

/**
 * The plain-text 404 for unknown or outdated script requests.
 */
const notFound = () => {
  return HttpServerResponse.raw('Not found', { headers: { 'cache-control': 'no-store' }, status: 404 });
};

/**
 * Serves a browser script; only versioned requests may be cached, and then forever.
 */
const scriptResponse = (body: string, isImmutable: boolean) => {
  return HttpServerResponse.raw(body, {
    headers: {
      'cache-control': isImmutable ? IMMUTABLE_CACHE : 'no-store',
      'content-type': 'text/javascript;charset=utf-8',
      'x-content-type-options': 'nosniff',
    },
  });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly.
 */
const serveScript = (assets: FrontendAssets, request: Request, body: string) => {
  const version = Option.flatMap(requestUrl(request), (url) => {
    return nonEmptySearchParam(url, 'v');
  });

  if (Option.isSome(version) && version.value !== assets.version) {
    return notFound();
  }

  return scriptResponse(body, Option.isSome(version));
};

/**
 * Serves a code-split chunk of the browser bundle by name.
 */
const serveChunk = (assets: FrontendAssets, name: string) => {
  const chunk = Record.get(assets.chunks, `${name}.js`);

  if (Option.isNone(chunk)) {
    return notFound();
  }

  return scriptResponse(chunk.value, true);
};

/**
 * The export a client entry id names after its `#`, or an empty name when it has none.
 */
export const clientExportName = (entryId: string) => {
  return Option.getOrElse(Array.get(String.split(entryId, '#'), 1), () => {
    return '';
  });
};

/**
 * Actions serving the browser scripts, which need no signed-in user.
 */
export const scriptActions = (assets: FrontendAssets) => {
  return {
    boot: createAction(studioRoutes.boot, ({ request }) => {
      return HttpServerResponse.toWeb(serveScript(assets, request, assets.boot));
    }),
    chunk: createAction(studioRoutes.chunk, ({ params }) => {
      return HttpServerResponse.toWeb(serveChunk(assets, params.name));
    }),
    script: createAction(studioRoutes.script, ({ request }) => {
      return HttpServerResponse.toWeb(serveScript(assets, request, assets.script));
    }),
  };
};
