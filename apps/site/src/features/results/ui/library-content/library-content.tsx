import type { Handle } from 'remix/component';

import { type GalleryPageSchema, galleryPosition, type GalleryQuery } from '#src/features/generations/model/gallery-views.ts';
import { GalleryPagination } from '#src/features/generations/ui/gallery-pagination/gallery-pagination.tsx';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { pageImages } from '#src/features/results/model/gallery-images.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.tsx';

import styles from '#src/features/results/ui/library-content/library-content.module.css';

/**
 * Props of {@link LibraryContent}: the page of images it shows and the gallery query that names it.
 */
interface LibraryContentProps {
  readonly page: typeof GalleryPageSchema.Type;
  readonly query: GalleryQuery;
}

/**
 * The images of a loaded library page in a grid sectioned by day, starting under the page's head, followed by the
 * links to older and newest images.
 */
export const LibraryContent = (handle: Handle<LibraryContentProps>) => {
  return () => {
    const { page, query } = handle.props;

    return (
      <div class={styles.content}>
        <ImageGrid byDay images={pageImages(page)} />
        <GalleryPagination
          hrefAfter={(cursor) => {
            return libraryPageHref(query.filter, cursor);
          }}
          next={page.nextCursor}
          position={galleryPosition(query)}
        />
      </div>
    );
  };
};
