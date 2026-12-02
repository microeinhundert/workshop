import { MAX_ORIGINAL_BYTES } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';

import { fileNotDelivered, fileTooLarge, type SnapshotFileFailure } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import type { DownloadLimit } from '#src/shared/api/bounded-download.ts';

/**
 * How much a snapshot file download may hold and how it fails: past {@link MAX_ORIGINAL_BYTES}, declared or streamed,
 * it is refused, and an unreadable or broken-off answer is a failed delivery.
 */
export const SNAPSHOT_FILE_LIMIT: DownloadLimit<SnapshotFileFailure> = {
  failed: fileNotDelivered,
  maxBytes: MAX_ORIGINAL_BYTES,
  tooLarge: fileTooLarge,
};
