import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { requireDownloadTarget, type SnapshotDownloadVariant } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotDownloadRefusal } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { requireDownloadRights } from '@microeinhundert/studio-image-search/shared/model/snapshot-rights.ts';
import { Effect } from 'effect';

import type { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { refusalNote } from '#src/features/snapshots/model/snapshot-download-notes.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';

/**
 * A download the rights or the original's availability refuse of a photograph, as the refusal that names the photograph
 * and says why in words.
 */
const refused = (detail: SnapshotDetail) => {
  return (reason: SnapshotDownloadRefusal) => {
    return SnapshotDownloadRefusedError.make({
      message: `${detail.id} cannot be used: ${refusalNote(reason)}`,
      reason,
    });
  };
};

/**
 * The photograph's reuse rights checked under the licence mode before anything of it is fetched or judged by size, so a
 * licence refusal outranks every other.
 */
export const requireRights = (detail: SnapshotDetail, mode: LicenceMode) => {
  return domain(() => {
    return requireDownloadRights(detail, mode);
  }).pipe(Effect.mapError(refused(detail)));
};

/**
 * What a variant of the photograph downloads, checked against the photograph's rights under the licence mode and
 * against its host, format and size before anything is fetched.
 */
export const downloadTarget = (detail: SnapshotDetail, mode: LicenceMode, variant: SnapshotDownloadVariant) => {
  return domain(() => {
    return requireDownloadTarget(detail, mode, variant);
  }).pipe(Effect.mapError(refused(detail)));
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
