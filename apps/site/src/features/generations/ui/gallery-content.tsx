import type { Handle } from 'remix/component';

import type { GalleryPageSchema, GalleryQuery } from '#src/features/generations/model/gallery-views.ts';
import { CollectionToolbar } from '#src/features/generations/ui/collection-toolbar/collection-toolbar.tsx';
import { GalleryPagination } from '#src/features/generations/ui/gallery-pagination/gallery-pagination.tsx';
import { GenerationGrid } from '#src/features/generations/ui/generation-grid/generation-grid.tsx';

/**
 * Props of {@link GalleryContent}: the gallery page it shows and the gallery query that names it.
 */
interface GalleryContentProps {
  readonly page: typeof GalleryPageSchema.Type;
  readonly query: GalleryQuery;
}

/**
 * The content of a loaded gallery page: the count, the cards and the paging links.
 */
export const GalleryContent = (handle: Handle<GalleryContentProps>) => {
  return () => {
    const { page, query } = handle.props;

    return (
      <>
        <CollectionToolbar filter={query.filter} page={page} />
        <GenerationGrid cards={page.generations} />
        <GalleryPagination next={page.nextCursor} query={query} />
      </>
    );
  };
};
