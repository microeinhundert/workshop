import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotFileMediaType } from '@microeinhundert/studio-image-search/shared/model/snapshot-file-format.ts';
import { Context, type Effect, type Option, type Scope, type Stream } from 'effect';

import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A provider's file as it arrives: its bytes, untouched, as a stream that is cut off with a failure once it runs past
 * the size cap or stalls, the allowed media type its answer declared and the size it declared, which is within the cap.
 */
export interface SnapshotFile {
  readonly body: Stream.Stream<Uint8Array, StudioFailure>;
  readonly mediaType: SnapshotFileMediaType;
  readonly size: Option.Option<number>;
}

/**
 * A provider's file held in memory: its bytes, untouched, and the allowed media type its answer declared.
 */
export interface SnapshotBytes {
  readonly data: Uint8Array;
  readonly mediaType: SnapshotFileMediaType;
}

/**
 * Port that opens the file of a download target at its provider, byte for byte, under the download policy: the
 * address and every redirect on an allowed host, an allowed media type, and the size cap by the declared size and by
 * the bytes that stream.
 */
export interface SnapshotFilesPort {
  /**
   * Leaves the response in the scope of the caller, which is the request's: the web handler transfers that scope to a
   * body it sends, so it stays open while the body streams and closes, cancelling the transfer, when the body ends,
   * the client disconnects or the request is interrupted, and it closes with the request when no body is sent, as for
   * a `HEAD`.
   */
  readonly download: (target: SnapshotDownloadTarget) => Effect.Effect<SnapshotFile, StudioFailure, Scope.Scope>;
  /**
   * Holds the whole file in memory instead, under a size cap of its own that cancels the transfer as soon as more
   * bytes than it have streamed, and closes the response with the read.
   */
  readonly read: (target: SnapshotDownloadTarget, maxBytes: number) => Effect.Effect<SnapshotBytes, StudioFailure>;
}

/**
 * The snapshot file source the download use cases depend on.
 */
export class SnapshotFiles extends Context.Service<SnapshotFiles, SnapshotFilesPort>()('@microeinhundert/studio-site/features/snapshots/model/snapshot-files/SnapshotFiles') {}
