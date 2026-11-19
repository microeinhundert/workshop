import { Effect, Option, Record, String } from 'effect';
import { Url, UrlParams } from 'effect/http';
import { createFileResponse } from 'remix/response/file';
import { createController } from 'remix/router';

import { notFoundResponse } from '@/app/http/responses';
import { OperationError } from '@/shared/model/errors';
import { STUDIO_CLIENT_SOURCE, studioRoutes } from '@/shared/ui/routes';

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
 * Cache policy of unversioned script URLs, which always serve the deployed script.
 */
const UNCACHED = 'no-store';

/**
 * Media type of every served script; Remix adds the UTF-8 charset when it sets the content type.
 */
const SCRIPT_TYPE = 'text/javascript';

/**
 * A query parameter's first value, treating an empty value like an absent one.
 */
export const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(UrlParams.getFirst(Url.urlParams(url), name), String.isNonEmpty);
};

/**
 * The URL of a script pinned to the deployed version.
 */
const versionedHref = (href: string, assets: FrontendAssets) => {
  return `${href}?v=${assets.version}`;
};

/**
 * A bundled script as a file.
 */
const scriptFile = (name: string, source: string) => {
  return new File([source], name, { type: SCRIPT_TYPE });
};

/**
 * Serves a script file: content type, length, `nosniff` and `HEAD` handling come from Remix.
 */
const scriptResponse = (request: Request, file: File, cacheControl: string) => {
  return createFileResponse(file, request, { cacheControl, etag: false, lastModified: false });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly; only
 * versioned requests may be cached, and then forever.
 */
const serveScript = (assets: FrontendAssets, context: { readonly request: Request; readonly url: URL }, source: string) => {
  const version = nonEmptySearchParam(context.url, 'v');

  if (Option.isNone(version)) {
    return scriptResponse(context.request, scriptFile(context.url.pathname, source), UNCACHED);
  }

  if (version.value !== assets.version) {
    return notFoundResponse();
  }

  return scriptResponse(context.request, scriptFile(context.url.pathname, source), IMMUTABLE_CACHE);
};

/**
 * Resolves the Studio client module to the deployed, versioned Studio script; other sources are not bundled.
 */
const studioScriptEntry = Effect.fnUntraced(function* (assets: FrontendAssets, source: string) {
  if (source !== STUDIO_CLIENT_SOURCE) {
    return yield* OperationError.make({ message: 'Studio has no bundled script for this client entry' });
  }

  return { href: versionedHref(studioRoutes.assets.script.href(), assets), importMap: { imports: {} }, preloads: [] };
});

/**
 * The script entries `render()` resolves hydrated components through: every client entry lives in the Studio script.
 */
export const studioScripts = (assets: FrontendAssets) => {
  return {
    getScriptEntry: (source: string) => {
      return Effect.runPromise(studioScriptEntry(assets, source));
    },
  };
};

/**
 * The versioned URL of the boot script every page loads.
 */
export const bootHref = (assets: FrontendAssets) => {
  return versionedHref(studioRoutes.assets.boot.href(), assets);
};

/**
 * The controller of the browser scripts, which need no signed-in user.
 */
export const assetsController = (assets: FrontendAssets) => {
  return createController(studioRoutes.assets, {
    actions: {
      boot: (context) => {
        return serveScript(assets, context, assets.boot);
      },
      chunk: (context) => {
        const name = `${context.params.name}.js`;

        return Option.match(Record.get(assets.chunks, name), {
          onNone: notFoundResponse,
          onSome: (source) => {
            return scriptResponse(context.request, scriptFile(name, source), IMMUTABLE_CACHE);
          },
        });
      },
      script: (context) => {
        return serveScript(assets, context, assets.script);
      },
    },
  });
};
