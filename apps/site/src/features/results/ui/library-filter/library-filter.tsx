import type { Handle } from 'remix/component';

import type { GalleryFilterSchema } from '#src/features/generations/model/gallery-views.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { StarIcon } from '#src/shared/ui/star-icon.tsx';

import styles from '#src/features/results/ui/library-filter/library-filter.module.css';

/**
 * The library filtered to the favorites.
 */
const FAVORITES_HREF = studioRoutes.pages.generations.href(null, {
  searchParams: {
    filter: 'favorites',
  },
});

/**
 * Props of {@link LibraryFilter}: the filter the library shows, if any.
 */
interface LibraryFilterProps {
  readonly filter: typeof GalleryFilterSchema.Type | undefined;
}

/**
 * The glass switch between all images and the favorites; the current choice sits on the lit lens.
 */
export const LibraryFilter = (handle: Handle<LibraryFilterProps>) => {
  return () => {
    const isFavorites = handle.props.filter === 'favorites';

    return (
      <nav aria-label="Show" class={styles.filter}>
        <a aria-current={isFavorites ? undefined : 'page'} class={styles.choice} data-rmx-prefetch="intent" href={studioRoutes.pages.home.href()}>
          All
        </a>
        <a aria-current={isFavorites ? 'page' : undefined} class={styles.choice} data-rmx-prefetch="intent" href={FAVORITES_HREF}>
          <StarIcon />
          Favorites
        </a>
      </nav>
    );
  };
};
