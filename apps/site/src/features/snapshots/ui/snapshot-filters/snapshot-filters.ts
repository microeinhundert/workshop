import type { Html } from '@effect/ui/html';
import { FORM_FIELD_CONTROL, FormField } from '@studio/ui/shared/ui/form-field/form-field.ts';
import { Form } from '@studio/ui/shared/ui/form/form.ts';
import { Array } from 'effect';

import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { choiceValue, SNAPSHOT_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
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
 * One filter as a {@link FormField} with the list of its choices, its current one selected.
 */
const SnapshotFiltersChoice = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersChoiceOptions<Msg>) => {
  const { choice, query } = options.props;
  const current = choiceValue(query, choice.name);

  return FormField(h, {
    control: (field) => {
      return field
        .control(h.select)
        .attr('name', choice.name)
        .value(current)
        .class(FORM_FIELD_CONTROL)
        .on('change', ({ value }) => {
          return options.onChange({
            name: choice.name,
            value,
          });
        })
        .children(
          ...Array.map(choice.options, (option) => {
            return h.option.key(option.value).attr('value', option.value).children(option.label);
          }),
        );
    },
    key: choice.name,
    props: {
      label: choice.label,
    },
  });
};

/**
 * The camera model a person types, which narrows the camera as they type: each keystroke writes the address, and the
 * page's query waits for the typing to pause before it searches.
 */
const SnapshotFiltersModel = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          name: 'cameraModel',
          placeholder: 'Any model, such as X100V',
          type: 'search',
        })
        .value(choiceValue(options.props.query, 'cameraModel'))
        .class(FORM_FIELD_CONTROL)
        .on('input', ({ value }) => {
          return options.onChange({
            name: 'cameraModel',
            value,
          });
        });
    },
    key: 'cameraModel',
    props: {
      label: 'Camera model',
    },
  });
};

/**
 * The Snapshot Finder's filters, a search form on the Studio's {@link Form}: each one a labelled choice that applies as
 * soon as it changes, and a camera model that applies as it is typed, so its submit sends nothing; without JavaScript,
 * Enter in the camera model submits every filter to the Snapshot Finder's address. Every filter is judged from the
 * snapshot's evidence; the five-year capture window always holds.
 */
export const SnapshotFilters = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return Form(h, {
    view: (form) => {
      return form
        .root(h.form)
        .attrs({
          action: StudioRoute.print(StudioRoute.Snapshots()),
          'aria-label': 'Snapshot filters',
          method: 'get',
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
    },
  });
};
