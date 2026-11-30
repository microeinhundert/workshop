import { requireDownloadTarget } from '@studio/image-search/shared/model/snapshot-download-target.ts';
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
 * The photograph's detail and what the request downloads of it, checked again against the photograph's rights, host,
 * format and size before anything is fetched.
 */
export const planDownload = Effect.fnUntraced(function* (snapshot: SnapshotService['Service'], request: SnapshotDownloadRequest) {
  const detail = yield* snapshot.detail(request.id);

  const target = yield* domain(() => {
    return requireDownloadTarget(detail, request.licenceMode, request.variant);
  }).pipe(Effect.mapError(refused));

  return {
    detail,
    target,
  };
});
