import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { requireDownloadTarget, type SnapshotDownloadVariant } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotDownloadRefusal } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { Effect } from 'effect';

import type { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { refusalNote } from '#src/features/snapshots/model/snapshot-download-notes.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';

/**
 * A download the rights or the original's availability refuse, as the refusal that says why in words.
 */
const refused = (reason: SnapshotDownloadRefusal) => {
  return SnapshotDownloadRefusedError.make({
    message: refusalNote(reason),
    reason,
  });
};

/**
 * What a variant of the photograph downloads, checked against the photograph's rights under the licence mode and
 * against its host, format and size before anything is fetched.
 */
export const downloadTarget = (detail: SnapshotDetail, mode: LicenceMode, variant: SnapshotDownloadVariant) => {
  return domain(() => {
    return requireDownloadTarget(detail, mode, variant);
  }).pipe(Effect.mapError(refused));
};

/**
 * The photograph's detail and what the request downloads of it, checked again against the photograph's rights, host,
 * format and size before anything is fetched.
 */
export const planDownload = Effect.fnUntraced(function* (snapshot: SnapshotService['Service'], request: SnapshotDownloadRequest) {
  const detail = yield* snapshot.detail(request.id);
  const target = yield* downloadTarget(detail, request.licenceMode, request.variant);

  return {
    detail,
    target,
  };
});
