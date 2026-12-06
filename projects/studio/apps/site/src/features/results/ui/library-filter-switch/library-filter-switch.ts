import type { Html } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';

import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

import styles from '#src/features/results/ui/library-filter-switch/library-filter-switch.module.css';

/**
 * Props of {@link LibraryFilterSwitch}: the filter the library shows.
 */
export interface LibraryFilterSwitchProps {
  readonly filter: LibraryFilter;
}

/**
 * Props of {@link LibraryFilterSwitchChoice}: the filter it leads to, and whether the library shows it.
 */
interface LibraryFilterSwitchChoiceProps {
  readonly filter: LibraryFilter;
  readonly isCurrent: boolean;
}

/**
 * Options of {@link LibraryFilterSwitchChoice}.
 */
interface LibraryFilterSwitchChoiceOptions {
  /**
   * The props of the choice.
   */
  readonly props: LibraryFilterSwitchChoiceProps;
}

/**
 * One choice of the switch, marked as the current page while the library shows it.
 */
const LibraryFilterSwitchChoice = <Msg>(h: Html.H<Msg>, options: LibraryFilterSwitchChoiceOptions) => {
  const { filter, isCurrent } = options.props;

  return h.a
    .attrs({
      'aria-current': isCurrent ? 'page' : undefined,
      href: libraryPageHref(filter),
    })
    .class(styles.choice);
};

/**
 * Options of {@link LibraryFilterSwitch}.
 */
export interface LibraryFilterSwitchOptions {
  /**
   * The props of the switch.
   */
  readonly props: LibraryFilterSwitchProps;
}

/**
 * The switch between the whole library and its favorites, as a navigation of two links.
 */
export const LibraryFilterSwitch = <Msg>(h: Html.H<Msg>, options: LibraryFilterSwitchOptions) => {
  const { props } = options;

  const isFavorites = props.filter === 'favorites';

  return h.nav
    .attr('aria-label', 'Show')
    .class(styles.filter)
    .children(
      LibraryFilterSwitchChoice(h, {
        props: {
          filter: undefined,
          isCurrent: !isFavorites,
        },
      }).children('All'),
      LibraryFilterSwitchChoice(h, {
        props: {
          filter: 'favorites',
          isCurrent: isFavorites,
        },
      }).children(StarIcon(h), 'Favorites'),
    );
};
