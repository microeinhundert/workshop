import { Effect, Option } from 'effect';
import { Url, UrlParams } from 'effect/http';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { type FileDelivery, storedFileResponse } from '@/app/http/file-responses';
import { type FrontendOptions, type PageRequest, refFrom, type RefParams, userAction } from '@/app/http/page-runtime';
import { requireDownloadAsset } from '@/app/http/request-guards';
import { CompositionService } from '@/app/studio-service';
import { studioRoutes } from '@/shared/routes/studio-routes';

/**
 * Previews are revalidated on every view because they can be regenerated.
 */
const PREVIEW_DELIVERY: FileDelivery = { baseName: 'flux-preview', cacheControl: 'private, no-cache', disposition: 'inline' };

/**
 * Originals are private downloads that no cache keeps.
 */
const DOWNLOAD_DELIVERY: FileDelivery = { baseName: 'flux-composition', cacheControl: 'private, no-store', disposition: 'attachment' };

/**
 * A query parameter's first value, or `undefined` when it is absent.
 */
const searchParam = (url: URL, name: string) => {
  return Option.getOrUndefined(UrlParams.getFirst(Url.urlParams(url), name));
};

/**
 * Serves a cached or freshly rendered preview of a finished generation.
 */
const previewImage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const asset = yield* studio.image(ref, searchParam(page.url, 'width'), searchParam(page.url, 'view'));

  return yield* storedFileResponse(asset, page.request, PREVIEW_DELIVERY);
});

/**
 * Streams the original image of a finished generation as a download.
 */
const originalDownload = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const stored = yield* studio.download(ref);
  const asset = yield* Effect.fromResult(requireDownloadAsset(stored));

  return yield* storedFileResponse(asset, page.request, DOWNLOAD_DELIVERY);
});

/**
 * The controller of the private image files of finished generations, served only to their signed-in owner.
 */
export const filesController = (options: FrontendOptions) => {
  const { files } = studioRoutes;

  return createController(files, {
    actions: {
      download: userAction(options, files.download, originalDownload),
      image: userAction(options, files.image, previewImage),
    },
    middleware: [requireChatGptUser],
  });
};
