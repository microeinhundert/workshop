import type { Html } from '@effect/ui/html';
import { Array } from 'effect';

import { choiceValue, SNAPSHOT_FILTER_CHOICES, type SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import type { SnapshotFilterName, SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-filters/snapshot-filters.module.css';

/**
 * A filter the person changed: its name and the value it now holds, as its address carries it.
 */
export interface SnapshotFilterChange {
  readonly name: SnapshotFilterName;
  readonly value: string;
}

/**
 * Options of {@link SnapshotFilters}: the message a changed filter sends (`onChange`), and the query the filters show,
 * as its `props`.
 */
export interface SnapshotFiltersOptions<Msg> {
  readonly onChange: (change: SnapshotFilterChange) => Msg;
  readonly props: {
    readonly query: SnapshotQuery;
  };
}

/**
 * Options of {@link SnapshotFiltersChoice}: the filters' message, and the query with the choice it draws, as its
 * `props`.
 */
interface SnapshotFiltersChoiceOptions<Msg> {
  readonly onChange: (change: SnapshotFilterChange) => Msg;
  readonly props: {
    readonly choice: SnapshotFilterChoice;
    readonly query: SnapshotQuery;
  };
}

/**
 * One filter as a labelled list of its choices, its current one selected.
 */
const SnapshotFiltersChoice = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersChoiceOptions<Msg>) => {
  const { choice, query } = options.props;
  const current = choiceValue(query, choice.name);

  return h.label.class(styles.field).children(
    h.span.class(styles.label).children(choice.label),
    h.select
      .attr('name', choice.name)
      .class(styles.control)
      .on('change', ({ value }) => {
        return options.onChange({
          name: choice.name,
          value,
        });
      })
      .children(
        ...Array.map(choice.options, (option) => {
          return h.option
            .key(option.value)
            .attrs({
              selected: option.value === current ? '' : undefined,
              value: option.value,
            })
            .children(option.label);
        }),
      ),
  );
};

/**
 * The camera model a person types, which narrows the camera when it is set.
 */
const SnapshotFiltersModel = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return h.label.class(styles.field).children(
    h.span.class(styles.label).children('Camera model'),
    h.input
      .attrs({
        autocomplete: 'off',
        name: 'cameraModel',
        placeholder: 'Any model, such as X100V',
        type: 'search',
        value: choiceValue(options.props.query, 'cameraModel'),
      })
      .class(styles.control)
      .on('change', ({ value }) => {
        return options.onChange({
          name: 'cameraModel',
          value,
        });
      }),
  );
};

/**
 * The Snapshot Finder's filters: each one a labelled choice that applies as soon as it changes, and a camera model
 * that applies once typed. Every filter is judged from the snapshot's evidence; the five-year capture window always
 * holds.
 */
export const SnapshotFilters = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return h.form
    .attrs({
      'aria-label': 'Snapshot filters',
      role: 'search',
    })
    .class(styles.filters)
    .children(
      ...Array.map(SNAPSHOT_FILTER_CHOICES, (choice) => {
        return SnapshotFiltersChoice(h, {
          onChange: options.onChange,
          props: {
            choice,
            query: options.props.query,
          },
        });
      }),
      SnapshotFiltersModel(h, options),
      h.p.class(styles.note).children('Only photographs taken in the last five years, by their capture date, are shown.'),
    );
};
