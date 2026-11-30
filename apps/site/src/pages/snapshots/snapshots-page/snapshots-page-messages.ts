import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotFilterNameSchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The route the Snapshot Finder's page renders.
 */
const SnapshotsPageRoute = StudioRoute.subset(['Snapshots']);

/**
 * Props of the Snapshot Finder's page: its whole route, whose search holds the filters and the snapshot its lightbox
 * shows (`?snapshot=`), which the page writes itself (as text, which `snapshotAddress` reads) with `Router.patchSearch` (`filteredSnapshots`, `namedSnapshot`), so
 * the address is the only copy of them.
 */
export const SnapshotsPageProps = Schema.Struct({
  route: SnapshotsPageRoute,
});

/**
 * What the Snapshot Finder's page hears: its gallery asked for the next page, as the page scrolled to its end or as
 * "Show more" or "Try again" was pressed; the person changed one of its filters, named as its address carries it; or
 * the person opened a snapshot's lightbox, the lightbox asked to close, to show the next or the previous snapshot, or
 * finished closing; or a snapshot's ID was asked to be copied (from a tile, or from the open lightbox), and its copy
 * succeeded or failed.
 */
export const SnapshotsPageMessage = UiSchema.TaggedEnum({
  ChangedSnapshotFilter: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  ClosedSnapshot: {},
  FailedCopySnapshotId: {},
  OpenedSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedCloseSnapshot: {},
  RequestedCopyIdSnapshotLightbox: {},
  RequestedCopySnapshotId: {
    id: SnapshotIdSchema,
  },
  RequestedMoreSnapshots: {},
  RequestedNextSnapshot: {},
  RequestedPreviousSnapshot: {},
  SucceededCopySnapshotId: {},
});

/**
 * The Snapshot Finder page's UI state: the snapshot its lightbox showed last (`shown`), which the lightbox keeps on
 * screen until its close has played out; the address names the open one, never the Model.
 */
export const SnapshotsPageModel = Schema.Struct({
  shown: Schema.Option(SnapshotIdSchema),
});
