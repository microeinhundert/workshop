import type { Html } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { Struct } from 'effect';

import { LibraryFilterSchema } from '#src/shared/model/library-filter.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

import styles from '#src/features/results/ui/library-filter-switch/library-filter-switch.module.css';

/**
 * Props of {@link LibraryFilterSwitch}: the library query the page shows, whose filter the switch marks and whose
 * search each choice keeps.
 */
export interface LibraryFilterSwitchProps {
  readonly query: LibraryQuery;
}

/**
 * Props of {@link LibraryFilterSwitchChoice}: the library query it leads to, and whether the library shows it.
 */
interface LibraryFilterSwitchChoiceProps {
  readonly isCurrent: boolean;
  readonly query: LibraryQuery;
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
  const { isCurrent, query } = options.props;

  return h.a
    .attrs({
      'aria-current': isCurrent ? 'page' : undefined,
      href: libraryPageHref(query),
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
 * The switch between the whole library and its favorites, as a navigation of two links that keep the words searched
 * for.
 */
export const LibraryFilterSwitch = <Msg>(h: Html.H<Msg>, options: LibraryFilterSwitchOptions) => {
  const { query } = options.props;

  const isFavorites = query.filter === 'favorites';
  const unfiltered = Struct.omit(query, ['cursor', 'filter']);

  return h.nav
    .attr('aria-label', 'Show')
    .class(styles.filter)
    .children(
      LibraryFilterSwitchChoice(h, {
        props: {
          isCurrent: !isFavorites,
          query: unfiltered,
        },
      }).children('All'),
      LibraryFilterSwitchChoice(h, {
        props: {
          isCurrent: isFavorites,
          query: Struct.assign(unfiltered, {
            filter: LibraryFilterSchema.make('favorites'),
          }),
        },
      }).children(StarIcon(h), 'Favorites'),
    );
};
