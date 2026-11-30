import type { Html } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/shared/ui/star.ts';
import { placeNameOf } from '@studio/image-search/shared/model/search-query.ts';
import { IconButtonLink } from '@studio/ui/shared/ui/icon-button/icon-button.ts';

import type { SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { isFavoritesRoute } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

/**
 * Options of {@link SnapshotsPageHeading}: the filters the search runs with and the page's route, as its `props`.
 */
export interface SnapshotsPageHeadingOptions {
  readonly props: {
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
        title: 'Favorite snapshots',
      },
    }),
  ];
};

/**
 * The heading of the search page: its title, a button to the favorites and the place and the years it searches.
 */
const SnapshotsPageSearchHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
  return [
    PageHeader(h, {
      controls: [
        IconButtonLink(h, {
          props: {
            href: StudioRoute.print(StudioRoute.SnapshotFavorites()),
            label: 'Favorites',
          },
        }).children(StarIcon(h)),
      ],
      facts: [h.span.children(`Recent photographs from ${placeNameOf(options.props.query)}, taken in the last five years, from Wikimedia Commons and Openverse`)],
      props: {
        title: 'Snapshots',
      },
    }),
  ];
};

/**
 * The page's heading: the favorites page's or the search's.
 */
export const SnapshotsPageHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
  if (isFavoritesRoute(options.props.route)) {
    return SnapshotsPageFavoritesHeading(h);
  }

  return SnapshotsPageSearchHeading(h, options);
};
