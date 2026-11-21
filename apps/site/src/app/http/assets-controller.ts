import { Option, Record } from 'effect';
import { detectMimeType } from 'remix/mime';
import { createFileResponse } from 'remix/response/file';
import { createController } from 'remix/router';

import { notFoundResponse } from '#src/app/http/error-responses.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { nonEmptySearchParam } from '#src/app/http/search-params.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Cache policy of versioned scripts and content-hashed files, whose URL changes whenever their content does.
 */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

/**
 * Cache policy of unversioned script URLs, which always serve the deployed script.
 */
const UNCACHED = 'no-store';

/**
 * Built browser code as a file of the media type its name implies.
 */
const builtFile = (name: string, source: string) => {
  return new File([source], name, {
    type: detectMimeType(name) ?? '',
  });
};

/**
 * Serves a built file: content type, length, `nosniff` and `HEAD` handling come from Remix.
 */
const assetResponse = (request: Request, file: File, cacheControl: string) => {
  return createFileResponse(file, request, {
    cacheControl,
    etag: false,
    lastModified: false,
  });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly; only
 * versioned requests may be cached, and then forever.
 */
const serveScript = (
  assets: FrontendAssets,
  context: {
    readonly request: Request;
    readonly url: URL;
  },
  source: string,
) => {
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
