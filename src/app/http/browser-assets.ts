import { Effect, Option, Record, String } from 'effect';
import { Url, UrlParams } from 'effect/http';
import { detectMimeType } from 'remix/mime';
import { createFileResponse } from 'remix/response/file';
import { createController } from 'remix/router';

import { notFoundResponse } from '@/app/http/responses';
import { OperationError } from '@/shared/model/errors';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { STUDIO_CLIENT_SOURCE } from '@/shared/ui/client-entry';

/**
 * The built browser bundle: the boot and Studio scripts, the content-hashed shared chunks and stylesheet by file
 * name, the stylesheet's file name and the deployed version that versioned script URLs must name.
 */
export interface FrontendAssets {
  readonly boot: string;
  readonly files: Record<string, string>;
  readonly script: string;
  readonly stylesheet: string;
  readonly version: string;
}

/**
 * Cache policy of versioned scripts and content-hashed files, whose URL changes whenever their content does.
 */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

/**
 * Cache policy of unversioned script URLs, which always serve the deployed script.
 */
const UNCACHED = 'no-store';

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
 * Built browser code as a file of the media type its name implies.
 */
const builtFile = (name: string, source: string) => {
  return new File([source], name, { type: detectMimeType(name) ?? '' });
};

/**
 * Serves a built file: content type, length, `nosniff` and `HEAD` handling come from Remix.
 */
const assetResponse = (request: Request, file: File, cacheControl: string) => {
  return createFileResponse(file, request, { cacheControl, etag: false, lastModified: false });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly; only
 * versioned requests may be cached, and then forever.
 */
const serveScript = (assets: FrontendAssets, context: { readonly request: Request; readonly url: URL }, source: string) => {
  const version = nonEmptySearchParam(context.url, 'v');

  if (Option.isNone(version)) {
    return assetResponse(context.request, builtFile(context.url.pathname, source), UNCACHED);
  }

  if (version.value !== assets.version) {
    return notFoundResponse();
  }

  return assetResponse(context.request, builtFile(context.url.pathname, source), IMMUTABLE_CACHE);
};

/**
 * Serves a content-hashed shared chunk or the stylesheet by its file name, forever cacheable.
 */
const serveBuiltFile = (assets: FrontendAssets, request: Request, name: string) => {
  return Option.match(Record.get(assets.files, name), {
    onNone: notFoundResponse,
    onSome: (source) => {
      return assetResponse(request, builtFile(name, source), IMMUTABLE_CACHE);
    },
  });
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
 * The content-hashed URL of the stylesheet every page links.
 */
export const stylesheetHref = (assets: FrontendAssets) => {
  return studioRoutes.assets.file.href({ file: assets.stylesheet });
};

/**
 * The controller of the browser scripts and the stylesheet, which need no signed-in user.
 */
export const assetsController = (assets: FrontendAssets) => {
  return createController(studioRoutes.assets, {
    actions: {
      boot: (context) => {
        return serveScript(assets, context, assets.boot);
      },
      file: (context) => {
        return serveBuiltFile(assets, context.request, context.params.file);
      },
      script: (context) => {
        return serveScript(assets, context, assets.script);
      },
    },
  });
};
