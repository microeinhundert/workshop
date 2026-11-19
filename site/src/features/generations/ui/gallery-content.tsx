import type { Handle } from 'remix/component';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { CollectionToolbar } from '@/features/generations/ui/collection-toolbar';
import { GalleryPagination } from '@/features/generations/ui/gallery-pagination';
import { GenerationGrid } from '@/features/generations/ui/generation-grid';
import { presentText } from '@/shared/lib/text';
import type { GalleryPosition } from '@/shared/rpc/studio-queries';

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
        <GalleryPagination next={presentText(page.next_cursor)} position={position} />
      </>
    );
  };
};
