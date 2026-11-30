import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SnapshotAssessmentDraftSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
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
 * the person pressed to save the filters as their defaults or asked to save a rating and notes, and each save ended, with the failure that ended it, if it failed; the person opened a snapshot's lightbox, the lightbox asked to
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
  CompletedSaveSnapshotChoice: {
    choice: SnapshotChoiceSchema,
    failure: Schema.Option(Schema.String),
  },
  FailedCopySnapshotId: {},
  OpenedSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedCloseSnapshot: {},
  RequestedCopySnapshotId: {
    id: SnapshotIdSchema,
  },
  RequestedMoreSnapshots: {},
  RequestedNextSnapshot: {},
  RequestedPreviousSnapshot: {},
  RequestedRejectSnapshot: {
    id: SnapshotIdSchema,
  },
  RequestedSaveAssessmentSnapshot: {
    id: SnapshotIdSchema,
    ...SnapshotAssessmentDraftSchema.fields,
  },
  RequestedToggleFavoriteSnapshot: {
    id: SnapshotIdSchema,
  },
  SucceededCopySnapshotId: {},
});

/**
 * The last save of a rating and notes the page ran: the snapshot it was for, whether it is still running, and why it
 * failed, if it did.
 */
const SnapshotsPageAssessmentSchema = Schema.Struct({
  failure: Schema.Option(Schema.String),
  id: Schema.Option(SnapshotIdSchema),
  isSaving: Schema.Boolean,
});

/**
 * The Snapshot Finder page's UI state: the snapshot its lightbox showed last (`shown`), which the lightbox keeps on
 * screen until its close has played out, and how the last save of a rating and notes stands (`assessment`), whether the person changed a filter on this visit (`isTouched`), after which
 * the address's filters, not their saved defaults, are the search's; the address names the open snapshot, never the Model.
 */
export const SnapshotsPageModel = Schema.Struct({
  assessment: SnapshotsPageAssessmentSchema,
  isTouched: Schema.Boolean,
  shown: Schema.Option(SnapshotIdSchema),
});
