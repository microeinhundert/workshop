import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotFilterNameSchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The routes the Snapshot Finder's page renders: its search, and the list of the favorite snapshots.
 */
const SnapshotsPageRoute = StudioRoute.subset(['SnapshotFavorites', 'Snapshots']);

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
 * the person pressed to save the filters as their defaults; the person opened a snapshot's lightbox, the lightbox asked to
 * close, to show the next or the previous snapshot, or finished closing; a tile, the lightbox or a key asked to
 * favorite a snapshot (or take its favorite back) or to reject it; or a snapshot's ID was asked to be copied (from a
 * tile, or from the open lightbox), and its copy succeeded or failed.
 */
export const SnapshotsPageMessage = UiSchema.TaggedEnum({
  ChangedSnapshotFilter: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  ClickedSaveDefaults: {},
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
  RequestedRejectSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedToggleFavoriteSnapshot: {
    id: SnapshotIdSchema,
  },
  SucceededCopySnapshotId: {},
});

/**
 * The Snapshot Finder page's UI state: the snapshot its lightbox showed last (`shown`), which the lightbox keeps on
 * screen until its close has played out, and whether the person changed a filter on this visit (`isTouched`), after which
 * the address's filters, not their saved defaults, are the search's; the address names the open snapshot, never the Model.
 */
export const SnapshotsPageModel = Schema.Struct({
  isTouched: Schema.Boolean,
  shown: Schema.Option(SnapshotIdSchema),
});
