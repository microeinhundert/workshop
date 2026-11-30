import type { Html } from '@effect/ui/html';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';
import { Array } from 'effect';

import type { ActiveFilter } from '#src/features/snapshots/model/snapshot-active-filters.ts';
import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-active-filters/snapshot-active-filters.module.css';

/**
 * Options of {@link SnapshotActiveFilters}: the message that takes a filter off (`onRemove`, with the filter's name), and
 * the filters that narrow the search, as its `props`.
 */
export interface SnapshotActiveFiltersOptions<Msg> {
  readonly onRemove: (name: SnapshotFilterName) => Msg;
  readonly props: {
    readonly filters: readonly ActiveFilter[];
  };
}

/**
 * The chips that tell what narrows the search, one for each filter, in a row that wraps: each is a button that takes its
 * filter off, named "Remove" and the words it shows, so the gallery's filters are readable and undoable without opening
 * the dialog. None while nothing narrows the search.
 */
export const SnapshotActiveFilters = <Msg>(h: Html.H<Msg>, options: SnapshotActiveFiltersOptions<Msg>) => {
  return Array.map(options.props.filters, (filter) => {
    return h.button
      .key(filter.name)
      .attrs({
        'aria-label': `Remove ${filter.label}`,
        type: 'button',
      })
      .class(styles.chip)
      .on('click', () => {
        return options.onRemove(filter.name);
      })
      .children(h.span.class(styles.label).children(filter.label), h.span.attr('aria-hidden', 'true').class(styles.remove).children(CloseIcon(h)));
  });
};
