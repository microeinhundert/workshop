import type { Html } from '@effect/ui/html';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { Array } from 'effect';

import type { ActiveFilter } from '#src/features/snapshots/model/snapshot-active-filters.ts';
import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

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
    return Chip(h, {
      element: h.button.attr('type', 'button'),
      props: {
        label: filter.label,
        removable: true,
        size: 'control',
        tone: 'glass',
      },
    })
      .key(filter.name)
      .attr('aria-label', `Remove ${filter.label}`)
      .on('click', () => {
        return options.onRemove(filter.name);
      });
  });
};
