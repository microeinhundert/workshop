import type { Html } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/shared/ui/star.ts';
import { placeNameOf } from '@studio/image-search/shared/model/search-query.ts';
import { ButtonLink } from '@studio/ui/shared/ui/button/button.ts';
import { IconButtonLink } from '@studio/ui/shared/ui/icon-button/icon-button.ts';
import { Function, Option, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { isCollectionRoute, isFavoritesRoute, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

/**
 * Options of {@link SnapshotsPageHeading}: the filters the search runs with, the page's route and the collection a
 * collection page lists, as its `props`.
 */
export interface SnapshotsPageHeadingOptions {
  readonly props: {
    readonly collection: SnapshotsPageResults['collectionMembers'];
    readonly query: SnapshotQuery;
    readonly route: typeof SnapshotsPageProps.Type.route;
  };
}

/**
 * The heading of the favorites page: its title, a button back to the search and what it lists.
 */
const SnapshotsPageFavoritesHeading = <Msg>(h: Html.H<Msg>) => {
  return [
    PageHeader(h, {
      facts: [h.span.children('The snapshots you saved, newest first')],
      props: {
        back: StudioRoute.print(StudioRoute.Snapshots()),
        sticky: true,
        title: 'Favorite snapshots',
      },
    }),
  ];
};

/**
 * The heading of the list of the collections: its title, a button back to the search and what it lists.
 */
const SnapshotsPageCollectionsHeading = <Msg>(h: Html.H<Msg>) => {
  return [
    PageHeader(h, {
      facts: [h.span.children('Keep snapshots together, newest collection first')],
      props: {
        back: StudioRoute.print(StudioRoute.Snapshots()),
        sticky: true,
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
          return h.span.children(`${size} snapshots, newest first`);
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
 * The heading of the search page: its title, buttons to the favorites and the collections and the place and the years
 * it searches.
 */
const SnapshotsPageSearchHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
  return [
    PageHeader(h, {
      controls: [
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
      ],
      facts: [h.span.children(`Recent photographs from ${placeNameOf(options.props.query)}, taken in the last five years, from Wikimedia Commons and Openverse`)],
      props: {
        sticky: true,
        title: 'Snapshots',
      },
    }),
  ];
};

/**
 * The page's heading: the favorites', the collections', one collection's or the search's. Each sticks, so it takes its
 * own room and the page's content starts below it however its facts wrap.
 */
export const SnapshotsPageHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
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
