import type { Html } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/views/star.ts';

import type { LibraryFilter } from '#src/features/generations/model/library-query.ts';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';

import styles from '#src/features/results/ui/library-filter-switch/library-filter-switch.module.css';

/**
 * Props of {@link LibraryFilterSwitch}: the filter the library shows.
 */
export interface LibraryFilterSwitchProps {
  readonly filter: LibraryFilter;
}

/**
 * One choice of the switch, marked as the current page while the library shows it.
 */
const LibraryFilterSwitchChoice = <Msg>(h: Html.H<Msg>, filter: LibraryFilter, isCurrent: boolean) => {
  return h.a
    .attrs({
      'aria-current': isCurrent ? 'page' : undefined,
      href: libraryPageHref(filter),
    })
    .class(styles.choice);
};

/**
 * The switch between the whole library and its favorites, as a navigation of two links.
 */
export const LibraryFilterSwitch = <Msg>(h: Html.H<Msg>, props: LibraryFilterSwitchProps) => {
  const isFavorites = props.filter === 'favorites';

  return h.nav
    .attr('aria-label', 'Show')
    .class(styles.filter)
    .children(LibraryFilterSwitchChoice(h, undefined, !isFavorites).children('All'), LibraryFilterSwitchChoice(h, 'favorites', isFavorites).children(StarIcon(h), 'Favorites'));
};
