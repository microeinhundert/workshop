import { Effect } from 'effect';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { type FileDelivery, storedFileResponse } from '@/app/http/file-responses';
import { refFrom, type RefParams } from '@/app/http/generation-route-params';
import type { PageRequest } from '@/app/http/page-render';
import { decodeQuery } from '@/app/http/search-params';
import { type FrontendOptions, userAction } from '@/app/http/user-action';
import { CompositionService } from '@/app/studio-service';
import { PreviewRequestSchema } from '@/features/results/model/preview-policy';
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
 * Decodes the view and width a preview URL's query names.
 */
const previewRequest = decodeQuery(PreviewRequestSchema, 'Use gallery or detail preview with a numeric width');

/**
 * Serves a cached or freshly rendered preview of a finished generation.
 */
const previewImage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const request = yield* previewRequest(page.url);
  const studio = yield* CompositionService;
  const asset = yield* studio.image(ref, request);

  return yield* storedFileResponse(asset, page.request, PREVIEW_DELIVERY);
});

/**
 * Streams the original image of a finished generation as a download.
 */
const originalDownload = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const asset = yield* studio.download(ref);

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
