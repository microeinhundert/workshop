import type { Handle } from 'remix/component';

import type { LibraryFilter } from '#src/features/generations/model/library-query.ts';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { StarIcon } from '#src/shared/ui/star-icon.tsx';

import styles from '#src/features/results/ui/library-filter-switch/library-filter-switch.module.css';

/**
 * Props of {@link LibraryFilterSwitch}: the filter the library shows, if any.
 */
interface LibraryFilterSwitchProps {
  readonly filter: LibraryFilter;
}

/**
 * The glass switch between all images and the favorites; the current choice sits on the lit lens.
 */
export const LibraryFilterSwitch = (handle: Handle<LibraryFilterSwitchProps>) => {
  return () => {
    const isFavorites = handle.props.filter === 'favorites';

    return (
      <nav aria-label="Show" class={styles.filter}>
        <a aria-current={isFavorites ? undefined : 'page'} class={styles.choice} data-rmx-prefetch="intent" href={libraryPageHref(undefined)}>
          All
        </a>
        <a aria-current={isFavorites ? 'page' : undefined} class={styles.choice} data-rmx-prefetch="intent" href={libraryPageHref('favorites')}>
          <StarIcon />
          Favorites
        </a>
      </nav>
    );
  };
};
