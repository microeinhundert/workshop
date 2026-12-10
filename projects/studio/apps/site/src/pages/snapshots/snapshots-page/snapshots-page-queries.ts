import { Subscription } from '@effect/ui';
import { Duration, Function, Match, Option, pipe, Stream } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { type SnapshotRetryTarget, SnapshotRetryTargetSchema } from '#src/features/snapshots/client/snapshot-retry.ts';
import { namedSnapshotId, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';
import { SnapshotsPageMessage, type SnapshotsPageModel, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { isCollectionRoute, searchedQueryOf, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key
 * search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The layers that answer the page's queries but the search through the Studio RPC client the entry provides; a test
 * that scripts the search provides these beside its own `SearchSnapshots`.
 */
export const SNAPSHOTS_PAGE_LIST_LAYERS = [ListSnapshotCollectionMembers.layer, ListSnapshotCollections.layer, ListSnapshotFavorites.layer, ListSnapshotMemberships.layer, ListSnapshotRejections.layer, ReadSnapshotPreferences.layer];

/**
 * The layers that answer the page's queries through the Studio RPC client the entry provides.
 */
export const SNAPSHOTS_PAGE_QUERY_LAYERS = [...SNAPSHOTS_PAGE_LIST_LAYERS, SearchSnapshots.layer];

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
 * The queries the Snapshot Finder's page shows: the snapshots of the collection a collection page names, the
 * collections and which of them hold the snapshot its lightbox shows, the favorites, the saved search defaults, the
 * rejections and the search itself, which waits for the defaults while the address names no filter and finds nothing
 * off the search.
 */
export const SNAPSHOTS_PAGE_QUERIES = {
  collectionMembers: {
    args: ({ props }: SnapshotsPageQueryArgs) => {
      return pipe(
        props.route,
        Option.liftPredicate(isCollectionRoute),
        Option.map(({ params }) => {
          return {
            id: params.collectionId,
          };
        }),
        Option.getOrUndefined,
      );
    },
    query: ListSnapshotCollectionMembers,
  },
  collections: {
    args: Function.constant({}),
    query: ListSnapshotCollections,
  },
  favorites: {
    args: Function.constant({}),
    query: ListSnapshotFavorites,
  },
  memberships: {
    args: ({ model, props }: SnapshotsPageQueryArgs) => {
      return pipe(
        namedSnapshotId(snapshotAddress(props.route.search.snapshot)),
        Option.orElse(() => {
          return model.shown;
        }),
        Option.map((snapshotId) => {
          return {
            snapshotId,
          };
        }),
        Option.getOrUndefined,
      );
    },
    query: ListSnapshotMemberships,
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
    onChange: Function.constant(SnapshotsPageMessage.LoadedSnapshots()),
    query: SearchSnapshots,
  },
};

/**
 * The Subscription that tells the page which path it shows, once it runs in the browser (the page keeps its state when
 * that is the path it holds) and again whenever the path changes, so the page, which one instance serves on the
 * Snapshot Finder's search, its favorites, its collections and each collection, starts a visit of its own on each; a
 * change to the search of the same path does not restart it.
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

/**
 * The list a route's "Try again" would load again, and whether its query is fetching already.
 */
interface RetryAttempt {
  readonly isWaiting: boolean;
  readonly target: SnapshotRetryTarget;
}

/**
 * What the retry reads of the page: its route, its Model and its query results.
 */
interface RetryPage extends SnapshotsPageQueryArgs {
  readonly queries: SnapshotsPageResults;
}

/**
 * A retry of a list, with whether the query that lists it is fetching.
 */
const attemptOn = (result: { readonly waiting: boolean }, target: SnapshotRetryTarget): RetryAttempt => {
  return {
    isWaiting: result.waiting,
    target,
  };
};

/**
 * The search's retry, once its filters are known.
 */
const searchAttemptOf = ({ model, props, queries }: RetryPage) => {
  return Option.map(searchedQueryOf(props, model, queries), (filters) => {
    return attemptOn(
      queries.snapshots,
      SnapshotRetryTargetSchema.cases.Search.make({
        filters,
      }),
    );
  });
};

/**
 * The retry of one collection's snapshots.
 */
const collectionAttemptOf = ({ queries }: RetryPage, id: SnapshotCollectionId) => {
  return attemptOn(
    queries.collectionMembers,
    SnapshotRetryTargetSchema.cases.Collection.make({
      id,
    }),
  );
};

/**
 * The list the route shows, with whether its query is fetching: one collection's snapshots, the favorites, the
 * collections, or the search once its filters are known; none while they are not. Every route of the page names one.
 */
const retryAttemptOf = (page: RetryPage): Option.Option<RetryAttempt> => {
  return Match.value(page.props.route).pipe(
    Match.tagsExhaustive({
      SnapshotCollection: ({ params }) => {
        return Option.some(collectionAttemptOf(page, params.collectionId));
      },
      SnapshotCollections: () => {
        return Option.some(attemptOn(page.queries.collections, SnapshotRetryTargetSchema.cases.Collections.make({})));
      },
      SnapshotFavorites: () => {
        return Option.some(attemptOn(page.queries.favorites, SnapshotRetryTargetSchema.cases.Favorites.make({})));
      },
      Snapshots: () => {
        return searchAttemptOf(page);
      },
    }),
  );
};

/**
 * The list the route shows, which a press on "Try again" loads again: none while that list's query is fetching already,
 * so a second press does not restart it, or while the search's filters are not known.
 */
export const retryOf = (page: RetryPage) => {
  return pipe(
    retryAttemptOf(page),
    Option.filter(({ isWaiting }) => {
      return !isWaiting;
    }),
    Option.map(({ target }) => {
      return {
        target,
      };
    }),
  );
};
