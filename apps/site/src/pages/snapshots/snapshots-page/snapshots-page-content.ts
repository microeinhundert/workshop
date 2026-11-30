import type { Html } from '@effect/ui/html';

import { SnapshotGallery, type SnapshotGalleryOptions } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * The page's content within its gutters: the gallery of the query the filters in the header's dialog show.
 */
export const SnapshotsPageContent = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryOptions<Msg>) => {
  return PageInset(h, PAGE_INSET.full).children(SnapshotGallery(h, options));
};
