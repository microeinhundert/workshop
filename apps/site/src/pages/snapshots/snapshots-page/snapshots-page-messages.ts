import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotFilterNameSchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The route the Snapshot Finder's page renders.
 */
const SnapshotsPageRoute = StudioRoute.subset(['Snapshots']);

/**
 * Props of the Snapshot Finder's page: its whole route, whose search holds the filters, which the page writes itself
 * with `Router.patchSearch` (`filteredSnapshots`), so the address is the only copy of them.
 */
export const SnapshotsPageProps = Schema.Struct({
  route: SnapshotsPageRoute,
});

/**
 * What the Snapshot Finder's page hears: its gallery asked for the next page, as the page scrolled to its end or as
 * "Show more" or "Try again" was pressed; or the person changed one of its filters, named as its address carries it.
 */
export const SnapshotsPageMessage = UiSchema.TaggedEnum({
  ChangedSnapshotFilter: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  RequestedMoreSnapshots: {},
});
