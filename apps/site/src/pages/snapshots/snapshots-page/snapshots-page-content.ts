import type { Html } from '@effect/ui/html';

import { type SnapshotFilterChange, SnapshotFilters } from '#src/features/snapshots/ui/snapshot-filters/snapshot-filters.ts';
import { SnapshotGallery, type SnapshotGalleryOptions } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/pages/snapshots/snapshots-page/snapshots-page.module.css';

/**
 * Options of {@link SnapshotsPageContent}: the gallery's, and the message a changed filter sends (`onChangeFilter`).
 */
interface SnapshotsPageContentOptions<Msg> extends SnapshotGalleryOptions<Msg> {
  readonly onChangeFilter: (change: SnapshotFilterChange) => Msg;
}

/**
 * The page's content within its gutters: the filters, beside the gallery from a laptop on and above it before, and the
 * gallery of the query they show.
 */
export const SnapshotsPageContent = <Msg>(h: Html.H<Msg>, options: SnapshotsPageContentOptions<Msg>) => {
  return PageInset(h, PAGE_INSET.full)
    .class(styles.layout)
    .children(
      SnapshotFilters(h, {
        onChange: options.onChangeFilter,
        props: {
          query: options.props.query,
        },
      }),
      SnapshotGallery(h, options),
    );
};
