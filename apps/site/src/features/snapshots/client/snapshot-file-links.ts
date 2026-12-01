import { SnapshotFileRoute } from '#src/shared/model/routes/snapshot-file-route.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';

/**
 * The address that saves the file a download request names, from the Worker, as an attachment: the licence mode and the
 * variant ride in its search, and the Worker checks the rights again when it serves it.
 */
export const originalHref = (request: SnapshotDownloadRequest) => {
  return SnapshotFileRoute.print(
    SnapshotFileRoute.Original({
      params: {
        id: request.id,
      },
      search: {
        licenceMode: request.licenceMode,
        variant: request.variant,
      },
    }),
  );
};

/**
 * The address that saves the attribution manifest of the file a download request names, as an attachment.
 */
export const attributionHref = (request: SnapshotDownloadRequest) => {
  return SnapshotFileRoute.print(
    SnapshotFileRoute.Attribution({
      params: {
        id: request.id,
      },
      search: {
        licenceMode: request.licenceMode,
        variant: request.variant,
      },
    }),
  );
};
