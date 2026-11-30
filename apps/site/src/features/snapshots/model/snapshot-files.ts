import type { SnapshotDownloadTarget } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotFileMediaType } from '@studio/image-search/shared/model/snapshot-file-format.ts';
import { Context } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * A provider's file as it arrived: its bytes, untouched, and the allowed media type its answer declared.
 */
export interface SnapshotFile {
  readonly bytes: Uint8Array;
  readonly mediaType: SnapshotFileMediaType;
}

/**
 * Port that downloads the file of a download target from its provider, byte for byte, under the download policy: the
 * address and every redirect on an allowed host, an allowed media type and the size cap.
 */
export interface SnapshotFilesPort {
  readonly download: (target: SnapshotDownloadTarget) => Operation<SnapshotFile>;
}

/**
 * The snapshot file source the download use cases depend on.
 */
export class SnapshotFiles extends Context.Service<SnapshotFiles, SnapshotFilesPort>()('@studio/site/features/snapshots/model/snapshot-files/SnapshotFiles') {}
