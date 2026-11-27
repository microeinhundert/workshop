import type { Handle } from 'remix/component';

import { type LibraryQuery, libraryStart } from '#src/features/generations/model/library-query.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingPagination } from '#src/features/generations/ui/listing-pagination/listing-pagination.remix.tsx';
import { pageImages } from '#src/features/results/model/library-images.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.remix.tsx';

import styles from '#src/features/results/ui/library-content/library-content.module.css';

/**
 * Props of {@link LibraryContent}: the page of images it shows and the library query that names it.
 */
interface LibraryContentProps {
  readonly page: ListingPage;
  readonly query: LibraryQuery;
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
        <ImageGrid byDay images={pageImages(page)} layout="images" />
        <ListingPagination
          hrefAfter={(cursor) => {
            return libraryPageHref(query.filter, cursor);
          }}
          next={page.nextCursor}
          start={libraryStart(query)}
        />
      </div>
    );
  };
};
