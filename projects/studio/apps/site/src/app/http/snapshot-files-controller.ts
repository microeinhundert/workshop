import { SnapshotManifestSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-manifest.ts';
import { Effect, Layer, Option } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { contentTypeOf } from '#src/app/http/content-types.ts';
import { snapshotRequestFrom } from '#src/app/http/snapshot-route-params.ts';
import { studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { type PageRequest, type RouteParams, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';

/**
 * The headers of a snapshot file saved from the Worker: private, never cached, never sniffed, and named for saving
 * under a plain ASCII name.
 */
const attachmentHeaders = (fileName: string) => {
  return {
    'cache-control': PRIVATE_UNCACHED,
    'content-disposition': `attachment; filename="${fileName}"`,
    'x-content-type-options': 'nosniff',
  };
};

/**
 * Encodes an attribution manifest as the JSON body of its download.
 */
const manifestJson = HttpServerResponse.schemaJson(SnapshotManifestSchema);

/**
 * Streams a snapshot's original, or its preview when the request asks for it, through the Worker as an attachment,
 * after its rights, host, format and size are checked again: the bytes are the provider's, untouched.
 */
const snapshotFile = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const request = yield* snapshotRequestFrom(page, params);
  const studio = yield* StudioService;
  const download = yield* studio.snapshotFile(request);

  return HttpServerResponse.stream(download.body, {
    contentLength: Option.getOrUndefined(download.size),
    contentType: contentTypeOf(download.mediaType),
    headers: attachmentHeaders(download.fileName),
  });
});

/**
 * Serves the attribution manifest of a snapshot's file as a JSON attachment, under the same checks as the file.
 */
const snapshotAttribution = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const request = yield* snapshotRequestFrom(page, params);
  const studio = yield* StudioService;
  const { fileName, manifest } = yield* studio.snapshotAttribution(request);

  return yield* manifestJson(manifest, {
    headers: attachmentHeaders(fileName),
  }).pipe(Effect.orDie);
});

/**
 * The routes of the Snapshot Finder's downloads, served only to a signed-in user: the provider's original (or the
 * preview, when asked for) and the attribution manifest beside it.
 */
export const snapshotFileRoutes = Layer.mergeAll(
  studioRoute(studioEndpoints.snapshots.original, userAction(studioEndpoints.snapshots.original, snapshotFile)),
  studioRoute(studioEndpoints.snapshots.attribution, userAction(studioEndpoints.snapshots.attribution, snapshotAttribution)),
);
