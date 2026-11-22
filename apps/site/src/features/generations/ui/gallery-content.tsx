import type { Handle } from 'remix/component';

import type { GalleryFilterSchema, GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';
import { CollectionToolbar } from '#src/features/generations/ui/collection-toolbar/collection-toolbar.tsx';
import { GalleryPagination } from '#src/features/generations/ui/gallery-pagination/gallery-pagination.tsx';
import { GenerationGrid } from '#src/features/generations/ui/generation-grid/generation-grid.tsx';
import type { GalleryPosition } from '#src/shared/rpc/studio-queries.ts';

/**
 * Props of {@link GalleryContent}: the gallery page it shows, the filter of its generations, if any, and the position
 * that page starts at.
 */
interface GalleryContentProps {
  readonly filter?: typeof GalleryFilterSchema.Type | undefined;
  readonly page: typeof GalleryPageSchema.Type;
  readonly position: GalleryPosition;
}

/**
 * The content of a loaded gallery page: the count, the cards and the paging links.
 */
export const GalleryContent = (handle: Handle<GalleryContentProps>) => {
  return () => {
    const { filter, page, position } = handle.props;

    return (
      <>
        <CollectionToolbar filter={filter} page={page} />
        <GenerationGrid cards={page.generations} />
        <GalleryPagination filter={filter} next={page.nextCursor} position={position} />
      </>
    );
  };
};
