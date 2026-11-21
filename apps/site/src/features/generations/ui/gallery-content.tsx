import type { Handle } from 'remix/component';

import type { GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';
import { CollectionToolbar } from '#src/features/generations/ui/collection-toolbar/collection-toolbar.tsx';
import { GalleryPagination } from '#src/features/generations/ui/gallery-pagination/gallery-pagination.tsx';
import { GenerationGrid } from '#src/features/generations/ui/generation-grid/generation-grid.tsx';
import type { GalleryPosition } from '#src/shared/rpc/studio-queries.ts';

/**
 * Props of {@link GalleryContent}: the gallery page it shows and the position that page starts at.
 */
interface GalleryContentProps {
  readonly page: typeof GalleryPageSchema.Type;
  readonly position: GalleryPosition;
}

/**
 * The content of a loaded gallery page: the count, the cards and the paging links.
 */
export const GalleryContent = (handle: Handle<GalleryContentProps>) => {
  return () => {
    const { page, position } = handle.props;

    return (
      <>
        <CollectionToolbar page={page} />
        <GenerationGrid cards={page.generations} />
        <GalleryPagination next={page.nextCursor} position={position} />
      </>
    );
  };
};
