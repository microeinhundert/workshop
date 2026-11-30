import type { Html } from '@effect/ui/html';

import { galleryNotices } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageBody } from '#src/pages/snapshots/snapshots-page/snapshots-page-body.ts';
import { SnapshotsPageHeading } from '#src/pages/snapshots/snapshots-page/snapshots-page-heading.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import type { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNotice } from '#src/pages/snapshots/snapshots-page/snapshots-page-notice.ts';
import { bodyProps, lightboxProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-props.ts';
import { isSavedAsDefaults, shownQuery, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Options of {@link SnapshotsPageShell}: the page's `props`, its `model` and the results of its `queries`, as its `props`.
 */
export interface SnapshotsPageShellOptions {
  readonly props: {
    readonly model: typeof SnapshotsPageModel.Type;
    readonly props: typeof SnapshotsPageProps.Type;
    readonly queries: SnapshotsPageResults;
  };
}

/**
 * The page in its shell: the heading with the filters the search runs with, the notice about a malformed snapshot in the
 * address, the gallery and the lightbox.
 */
export const SnapshotsPageShell = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageShellOptions) => {
  const { model, props, queries } = options.props;
  const query = shownQuery(props, model, queries);

  return PageShell(h, {
    content: [
      ...SnapshotsPageNotice(h, {
        props: props.route.search.snapshot,
      }),
      SnapshotsPageBody(h, {
        props: bodyProps(options.props, query),
      }),
      SnapshotsPageLightbox(h, {
        props: lightboxProps(props, model, queries),
      }),
    ],
    heading: SnapshotsPageHeading(h, {
      props: {
        collection: queries.collectionMembers,
        isSavedAsDefaults: isSavedAsDefaults(query, queries),
        notices: galleryNotices(queries.snapshots),
        query,
        route: props.route,
      },
    }),
  });
};
