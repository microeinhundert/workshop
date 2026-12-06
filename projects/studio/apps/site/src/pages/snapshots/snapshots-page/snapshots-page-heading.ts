import type { Html } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { IconButtonLink } from '@microeinhundert/studio-ui/shared/ui/icon-button/icon-button.ts';
import { Array, Function, Number, Option, pipe, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { activeFiltersOf } from '#src/features/snapshots/model/snapshot-active-filters.ts';
import { noticeCountOf, type SnapshotSearchNoticesSchema } from '#src/features/snapshots/model/snapshot-search-notices.ts';
import { SnapshotActiveFilters } from '#src/features/snapshots/ui/snapshot-active-filters/snapshot-active-filters.ts';
import { SnapshotFilterDialog } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.ts';
import { SnapshotNoticesDialog } from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog.ts';
import { SnapshotsPageMessage, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { isCollectionRoute, isFavoritesRoute, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

/**
 * Options of {@link SnapshotsPageHeading}.
 */
export interface SnapshotsPageHeadingOptions {
  /**
   * The filters the search runs with and whether they are the person's saved defaults, the page's route and the
   * collection a collection page lists.
   */
  readonly props: {
    readonly collection: SnapshotsPageResults['collectionMembers'];
    readonly isSavedAsDefaults: boolean;
    readonly notices: typeof SnapshotSearchNoticesSchema.Type;
    readonly query: SnapshotQuery;
    readonly route: typeof SnapshotsPageProps.Type.route;
  };
}

/**
 * The heading of the favorites page: its title, its subline and a button back to the search.
 */
const SnapshotsPageFavoritesHeading = <Msg>(h: Html.H<Msg>) => {
  return [
    PageHeader(h, {
      props: {
        back: StudioRoute.print(StudioRoute.Snapshots()),
        sticky: true,
        subline: 'The snapshots you starred, ready to set a scene.',
        title: 'Favorite snapshots',
      },
    }),
  ];
};

/**
 * The heading of the list of the collections: its title, its subline and a button back to the search.
 */
const SnapshotsPageCollectionsHeading = <Msg>(h: Html.H<Msg>) => {
  return [
    PageHeader(h, {
      props: {
        back: StudioRoute.print(StudioRoute.Snapshots()),
        sticky: true,
        subline: 'Keep the snapshots that belong together.',
        title: 'Collections',
      },
    }),
  ];
};

/**
 * The heading of a collection's page: its name once it has loaded, a button back to the collections and how many
 * snapshots it holds.
 */
const SnapshotsPageCollectionHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
  const collection = Option.map(AsyncResult.value(options.props.collection), ({ collection: found }) => {
    return found;
  });

  return [
    PageHeader(h, {
      facts: Option.toArray(
        Option.map(collection, ({ size }) => {
          return h.span.children(`${countedNoun(size, 'snapshot')}, newest first`);
        }),
      ),
      props: {
        back: StudioRoute.print(StudioRoute.SnapshotCollections()),
        sticky: true,
        title: Option.match(collection, {
          onNone: Function.constant('Collection'),
          onSome: ({ name }) => {
            return name;
          },
        }),
      },
    }),
  ];
};

/**
 * The search's filter dialog, which asks the page to write a changed filter to its address and to save the filters as the
 * person's defaults.
 */
const SnapshotsPageFilters = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  return SnapshotFilterDialog(h, {
    onEmit: {
      RequestedFilter: ({ name, value }) => {
        return SnapshotsPageMessage.RequestedFilterSnapshots({
          name,
          value,
        });
      },
      RequestedSaveDefaults: () => {
        return SnapshotsPageMessage.RequestedSaveDefaultsSnapshots();
      },
    },
    props: {
      isSavedAsDefaults: options.props.isSavedAsDefaults,
      query: options.props.query,
    },
  });
};

/**
 * The chips under the search's title, one for each filter that narrows the search, each taking its filter off.
 */
const SnapshotsPageActiveFilters = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  return SnapshotActiveFilters(h, {
    onRemove: (name) => {
      return SnapshotsPageMessage.RequestedFilterSnapshots({
        name,
        value: '',
      });
    },
    props: {
      filters: activeFiltersOf(options.props.query),
    },
  });
};

/**
 * The search notices dialog, drawn only while the search has notices, so it starts closed each time they come back;
 * nothing while there are none.
 */
const SnapshotsPageNotices = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  return pipe(
    options.props.notices,
    Option.liftPredicate((notices) => {
      return Number.isGreaterThan(noticeCountOf(notices), 0);
    }),
    Option.toArray,
    Array.map((notices) => {
      return SnapshotNoticesDialog(h, {
        props: notices,
      });
    }),
  );
};

/**
 * The search's controls: the button that opens the search and filter dialog, and the buttons to the collections and the
 * favorites.
 */
const SnapshotsPageSearchControls = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  return [
    ...SnapshotsPageNotices(h, options),
    SnapshotsPageFilters(h, options),
    ButtonLink(h, {
      props: {
        href: StudioRoute.print(StudioRoute.SnapshotCollections()),
        variant: 'secondary',
      },
    }).children('Collections'),
    IconButtonLink(h, {
      props: {
        href: StudioRoute.print(StudioRoute.SnapshotFavorites()),
        label: 'Favorites',
      },
    }).children(StarIcon(h)),
  ];
};

/**
 * The heading of the search page: its title, its subline, its controls, and a chip for each filter that narrows the search under the
 * title.
 */
const SnapshotsPageSearchHeading = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  return [
    PageHeader(h, {
      controls: SnapshotsPageSearchControls(h, options),
      facts: SnapshotsPageActiveFilters(h, options),
      props: {
        sticky: true,
        subline: 'Find a real photograph to set your scene.',
        title: 'Snapshots',
      },
    }),
  ];
};

/**
 * The page's heading: the favorites', the collections', one collection's or the search's. Each sticks, so it takes its
 * own room and the page's content starts below it however its facts wrap.
 */
export const SnapshotsPageHeading = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageHeadingOptions) => {
  const { route } = options.props;

  if (isFavoritesRoute(route)) {
    return SnapshotsPageFavoritesHeading(h);
  }

  if (isCollectionRoute(route)) {
    return SnapshotsPageCollectionHeading(h, options);
  }

  if (Predicate.isTagged(route, 'SnapshotCollections')) {
    return SnapshotsPageCollectionsHeading(h);
  }

  return SnapshotsPageSearchHeading(h, options);
};
