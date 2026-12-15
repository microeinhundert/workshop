import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema, SnapshotSchema } from '@microeinhundert/studio-image-search';
import { Schema } from 'effect';

import { SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { AssessmentRunsSchema } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { SnapshotAssessmentDraftSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotFilterNameSchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The routes the Snapshot Finder's page renders: its search, the list of the favorite snapshots, the list of the
 * collections and one collection's snapshots.
 */
const SnapshotsPageRoute = StudioRoute.subset(['SnapshotCollection', 'SnapshotCollections', 'SnapshotFavorites', 'Snapshots']);

/**
 * Props of the Snapshot Finder's page: its whole route, whose search holds the filters and the snapshot its lightbox
 * shows (`?snapshot=`), which the page writes itself (as text, which `snapshotAddress` reads) with `Router.patchSearch`
 * (`filteredSnapshots`, `namedSnapshot`), so the address is the only copy of them, and whose params name the
 * collection a collection page lists.
 */
export const SnapshotsPageProps = Schema.Struct({
  route: SnapshotsPageRoute,
});

/**
 * What the Snapshot Finder's page hears: its gallery asked for the next page, as the page scrolled to its end or as
 * "Show more" was pressed, or "Try again" after its list failed to load; the person changed one of its filters, named
 * as its address carries it; or the person pressed to save the filters as their defaults or asked to save a rating and
 * notes, and each save ended, with the failure that ended it, if it failed; the person opened a snapshot's lightbox,
 * the lightbox asked to close, to show the next or the previous snapshot, or finished closing; the gallery's pages
 * changed (`LoadedSnapshots`); a tile, the lightbox or a key asked to favorite a snapshot (or take its favorite back)
 * or to reject it; a snapshot's ID was asked to be copied (from a tile, or from the open lightbox), and its copy
 * succeeded or failed; or a person chose something of the collections (made, renamed or deleted one, or put a snapshot
 * in one or took it out), which the page saves like every other choice.
 */
export const SnapshotsPageMessage = UiSchema.TaggedEnum({
  ChangedSnapshotsPath: {
    path: Schema.String,
  },
  ClosedSnapshot: {},
  CompletedReadRejectionTime: {
    chosenAt: Schema.DateTimeUtcFromString,
    id: SnapshotIdSchema,
    isRejected: Schema.Boolean,
  },
  CompletedSaveSnapshotChoice: {
    choice: SnapshotChoiceSchema,
    failure: Schema.Option(Schema.String),
  },
  FailedCopySnapshotId: {},
  LoadedSnapshots: {},
  OpenedSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedCloseSnapshot: {},
  RequestedCollectionChoice: {
    change: SnapshotCollectionChoiceSchema,
  },
  RequestedCopySnapshotId: {
    id: SnapshotIdSchema,
  },
  RequestedFilterSnapshots: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  RequestedMoreSnapshots: {},
  RequestedMoveSnapshot: {
    direction: Schema.Literals(['next', 'previous']),
  },
  RequestedRejectSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedRetrySnapshots: {},
  RequestedSaveAssessmentSnapshot: {
    id: SnapshotIdSchema,
    ...SnapshotAssessmentDraftSchema.fields,
  },
  RequestedSaveDefaultsSnapshots: {},
  RequestedToggleFavoriteSnapshot: {
    id: SnapshotIdSchema,
  },
  SucceededCopySnapshotId: {},
});

/**
 * The Snapshot Finder page's UI state: the snapshot its lightbox showed last (`shown`), which the lightbox keeps on
 * screen until its close has played out, how the saves of the ratings and notes stand by snapshot (`assessments`),
 * which history never restores, the lightbox's snapshot as the page last listed it (`card`), which it keeps while a
 * save that takes the snapshot off the page's list (out of its collection, out of the favorites) leaves it open, so the
 * person can put it back, only while it is the snapshot shown, the collections whose deletion is in flight (`deleting`),
 * which a second request to delete one of them does not start again, the collection the page last saw made (`lastCreatedId`),
 * which keys the form that makes the next one, the snapshot the lightbox was moved on from while the next page loads
 * (`loadingAfter`), which opens the first snapshot of that page once it arrives, the path the page shows (`path`), and
 * whether the person changed a filter on this path (`isTouched`), after which the address's filters, not their saved
 * defaults, are the search's; the address names the open snapshot, never the Model.
 */
export const SnapshotsPageModel = Schema.Struct({
  assessments: AssessmentRunsSchema,
  card: Schema.Option(SnapshotSchema),
  deleting: Schema.HashSet(SnapshotCollectionIdSchema),
  isTouched: Schema.Boolean,
  lastCreatedId: Schema.Option(SnapshotCollectionIdSchema),
  loadingAfter: Schema.Option(SnapshotIdSchema),
  path: Schema.String,
  shown: Schema.Option(SnapshotIdSchema),
});
