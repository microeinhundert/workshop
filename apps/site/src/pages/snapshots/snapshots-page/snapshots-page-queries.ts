import { Subscription } from '@effect/ui';
import { Duration, Function, Option, Stream } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotsPageMessage, type SnapshotsPageModel, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { searchedQueryOf, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key
 * search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * What an entry of the page's queries reads to name its arguments: the Model, the props and the results of the queries
 * before it.
 */
interface SnapshotsPageQueryArgs {
  readonly model: typeof SnapshotsPageModel.Type;
  readonly props: typeof SnapshotsPageProps.Type;
  readonly queries: Pick<SnapshotsPageResults, 'preferences'>;
}

/**
 * The queries the Snapshot Finder's page shows: the favorites, the saved search defaults, the rejections and the search
 * itself, which waits for the defaults while the address names no filter and finds nothing on the favorites page.
 */
export const SNAPSHOTS_PAGE_QUERIES = {
  favorites: {
    args: Function.constant({}),
    query: ListSnapshotFavorites,
  },
  preferences: {
    args: Function.constant({}),
    query: ReadSnapshotPreferences,
  },
  rejections: {
    args: Function.constant({}),
    query: ListSnapshotRejections,
  },
  snapshots: {
    args: ({ model, props, queries }: SnapshotsPageQueryArgs) => {
      return Option.getOrUndefined(searchedQueryOf(props, model, queries));
    },
    debounce: SEARCH_PAUSE,
    dropPrevious: true,
    query: SearchSnapshots,
  },
};

/**
 * The Subscription that tells the page which path it shows, once it runs in the browser (the page keeps its state when
 * that is the path it holds) and again whenever the path changes, so the page, which one instance serves on the
 * Snapshot Finder's search and on its favorites, starts a visit of its own on each; a change to the search of the same
 * path does not restart it.
 */
export const snapshotsPathChange = (route: typeof SnapshotsPageProps.Type.route) => {
  return Subscription.make('SnapshotsPath', [StudioRoute.printPath(route)], ([path]) => {
    return Stream.make(
      SnapshotsPageMessage.ChangedSnapshotsPath({
        path,
      }),
    );
  });
};
