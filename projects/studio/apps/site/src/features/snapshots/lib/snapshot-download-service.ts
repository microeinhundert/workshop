import { manifestFileName, snapshotFileName } from '@microeinhundert/studio-image-search/shared/model/snapshot-file-name.ts';
import { snapshotManifest } from '@microeinhundert/studio-image-search/shared/model/snapshot-manifest.ts';
import { Context, DateTime, Effect, Layer } from 'effect';

import { planDownload } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';

/**
 * Builds the Snapshot Finder's download use cases on its detail and its file source.
 */
const make = Effect.gen(function* () {
  const snapshot = yield* SnapshotService;
  const snapshotFiles = yield* SnapshotFiles;

  /**
   * The plan of a request: its photograph's detail and the target it downloads.
   */
  const plan = (request: SnapshotDownloadRequest) => {
    return planDownload(snapshot, request);
  };

  /**
   * The photograph's file as a stream, byte for byte: its rights are checked again, and an unavailable original is refused instead of
   * becoming a smaller file; the preview is fetched only when the request asks for it.
   */
  const file = Effect.fn('SnapshotDownloads.file')(function* (request: SnapshotDownloadRequest) {
    const { detail, target } = yield* plan(request);
    const fetched = yield* snapshotFiles.download(target);

    return {
      body: fetched.body,
      fileName: snapshotFileName(detail, target.variant, fetched.mediaType),
      mediaType: fetched.mediaType,
      size: fetched.size,
    };
  });

  /**
   * The attribution manifest of the file the request names, under the same checks as the file, dated by the clock.
   */
  const attribution = Effect.fn('SnapshotDownloads.attribution')(function* (request: SnapshotDownloadRequest) {
    const { detail } = yield* plan(request);
    const now = yield* DateTime.now;
    const checkedOn = DateTime.formatIsoDateUtc(now);

    return {
      fileName: manifestFileName(detail, request.variant),
      manifest: snapshotManifest(detail, request.variant, checkedOn),
    };
  });

  return {
    attribution,
    file,
  };
});

/**
 * The Snapshot Finder's download use cases: a snapshot's original or, when asked for, its preview, and the attribution
 * manifest that goes with it, each after the rights are checked again.
 */
export class SnapshotDownloadService extends Context.Service<SnapshotDownloadService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-download-service/SnapshotDownloadService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
