import { Effect, Layer } from 'effect';

import { PRIVATE_IMMUTABLE, PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { creditHeaders } from '#src/app/http/credit-headers.ts';
import { type FileDelivery, storedFileResponse } from '#src/app/http/file-responses.ts';
import { refFrom } from '#src/app/http/generation-route-params.ts';
import { referenceFrom } from '#src/app/http/reference-route-params.ts';
import { decodeQuery } from '#src/app/http/search-params.ts';
import { studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { type PageRequest, type RouteParams, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { PreviewRequestSchema } from '#src/features/results/model/preview-spec.ts';

/**
 * Previews are private and never change under their URL, which names the preview version, so browsers keep them for
 * good.
 */
const PREVIEW_DELIVERY: FileDelivery = {
  baseName: 'flux-preview',
  cacheControl: PRIVATE_IMMUTABLE,
  disposition: 'inline',
};

/**
 * Originals are private downloads that no cache keeps.
 */
const DOWNLOAD_DELIVERY: FileDelivery = {
  baseName: 'flux-composition',
  cacheControl: PRIVATE_UNCACHED,
  disposition: 'attachment',
};

/**
 * Reference images are private downloads of what the user uploaded, which no cache keeps.
 */
const REFERENCE_DOWNLOAD_DELIVERY: FileDelivery = {
  baseName: 'flux-reference',
  cacheControl: PRIVATE_UNCACHED,
  disposition: 'attachment',
};

/**
 * Decodes the version, view and width a preview URL's query names.
 */
const previewRequest = decodeQuery(PreviewRequestSchema, 'Use the current preview version with a tile or detail view and a numeric width');

/**
 * Serves a cached or freshly rendered preview of a finished generation.
 */
const previewImage = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const ref = yield* refFrom(params);
  const request = yield* previewRequest(page.url);
  const studio = yield* StudioService;
  const asset = yield* studio.image(ref, request);

  return yield* storedFileResponse(asset, page.request, PREVIEW_DELIVERY);
});

/**
 * Streams the original image of a finished generation as a download.
 */
const originalDownload = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const ref = yield* refFrom(params);
  const studio = yield* StudioService;
  const { asset, sceneCredit } = yield* studio.download(ref);

  return yield* storedFileResponse(asset, page.request, {
    ...DOWNLOAD_DELIVERY,
    headers: creditHeaders(sceneCredit),
  });
});

/**
 * Serves a cached or freshly rendered preview of a reference image a generation was submitted with.
 */
const referencePreview = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const address = yield* referenceFrom(params);
  const request = yield* previewRequest(page.url);
  const studio = yield* StudioService;
  const asset = yield* studio.referenceImage(address, request);

  return yield* storedFileResponse(asset, page.request, PREVIEW_DELIVERY);
});

/**
 * Streams the original of a reference image a generation was submitted with as a download.
 */
const referenceDownload = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const address = yield* referenceFrom(params);
  const studio = yield* StudioService;
  const asset = yield* studio.referenceDownload(address);

  return yield* storedFileResponse(asset, page.request, REFERENCE_DOWNLOAD_DELIVERY);
});

/**
 * The routes of the private image files of finished generations and of the reference images they were submitted with,
 * served only to their signed-in owner.
 */
export const fileRoutes = Layer.mergeAll(
  studioRoute(studioEndpoints.files.download, userAction(studioEndpoints.files.download, originalDownload)),
  studioRoute(studioEndpoints.files.image, userAction(studioEndpoints.files.image, previewImage)),
  studioRoute(studioEndpoints.files.referenceDownload, userAction(studioEndpoints.files.referenceDownload, referenceDownload)),
  studioRoute(studioEndpoints.files.referenceImage, userAction(studioEndpoints.files.referenceImage, referencePreview)),
);
