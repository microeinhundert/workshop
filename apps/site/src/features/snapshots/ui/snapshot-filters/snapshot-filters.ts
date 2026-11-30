import type { Html } from '@effect/ui/html';
import { SceneSchema } from '@studio/image-search/shared/model/scene.ts';
import { MAX_TEXT_LENGTH } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { ChipGroup, type ChipGroupItem } from '@studio/ui/shared/ui/chip-group/chip-group.ts';
import { FORM_FIELD_CONTROL, FormField } from '@studio/ui/shared/ui/form-field/form-field.ts';
import { Form } from '@studio/ui/shared/ui/form/form.ts';
import { Array, Option, pipe } from 'effect';

import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { choiceValue } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { SNAPSHOT_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-filter-table.ts';
import { sceneLabel } from '#src/features/snapshots/model/snapshot-words.ts';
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
 * Options of {@link SnapshotFilters}: the message a changed filter sends (`onChange`), the message that saves the
 * filters as the person's defaults (`onSaveDefaults`), and the query the filters show and whether it is what the person
 * saved as their defaults already, as its `props`.
 */
export interface SnapshotFiltersOptions<Msg> {
  readonly onChange: (change: SnapshotFilterChange) => Msg;
  readonly onSaveDefaults: Msg;
  readonly props: {
    readonly isSavedAsDefaults: boolean;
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
 * The text box of the free text a person types, in German or English, passed to the providers as typed: each keystroke
 * writes the address, and the page's query waits for the typing to pause before it searches.
 */
const SnapshotFiltersText = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          maxlength: `${MAX_TEXT_LENGTH}`,
          name: 'text',
          placeholder: 'German or English, such as Biergarten',
          type: 'search',
        })
        .value(choiceValue(options.props.query, 'text'))
        .class(FORM_FIELD_CONTROL)
        .on('input', ({ value }) => {
          return options.onChange({
            name: 'text',
            value,
          });
        });
    },
    key: 'text',
    props: {
      label: 'Search',
    },
  });
};

/**
 * The scene chips, one for every scene, in the order of the scenes.
 */
const SCENE_CHIPS: readonly ChipGroupItem[] = Array.map(SceneSchema.literals, (scene) => {
  return {
    label: sceneLabel(scene),
    value: scene,
  };
});

/**
 * The button that clears the chosen scene, while one is chosen.
 */
const SnapshotFiltersSceneClear = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return pipe(
    options.props.query.scene,
    Option.fromUndefinedOr,
    Option.toArray,
    Array.map(() => {
      return h.button
        .attr('type', 'button')
        .class(styles.clear)
        .on('click', () => {
          return options.onChange({
            name: 'scene',
            value: '',
          });
        })
        .children('Clear scene');
    }),
  );
};

/**
 * The scene chips on the Studio's {@link ChipGroup}: a fixed table of German and English synonyms behind each, which
 * combines with the free text. The chosen scene is a form value named `scene`, so a native submit of the form keeps it.
 */
const SnapshotFiltersScenes = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return h.div.children(
    ChipGroup(h, {
      onPick: (value) => {
        return options.onChange({
          name: 'scene',
          value,
        });
      },
      props: {
        items: SCENE_CHIPS,
        label: 'Scenes',
        name: 'scene',
        value: options.props.query.scene ?? null,
      },
    }),
    ...SnapshotFiltersSceneClear(h, options),
  );
};

/**
 * What the button that saves the filters as the person's defaults says: that they are saved already, or what a press does.
 */
const defaultsLabel = (isSavedAsDefaults: boolean) => {
  if (isSavedAsDefaults) {
    return 'Saved as your defaults';
  }

  return 'Save as my defaults';
};

/**
 * The button that keeps the filters, the licence mode among them, as the defaults of every search whose address names no
 * filter; it rests while they are the defaults already.
 */
const SnapshotFiltersDefaults = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  const { isSavedAsDefaults } = options.props;

  return Button(h, {
    onPress: options.onSaveDefaults,
    props: {
      disabled: isSavedAsDefaults,
      variant: 'secondary',
    },
  }).children(defaultsLabel(isSavedAsDefaults));
};

/**
 * The search field and the scene chips under it. The two combine, and clearing either leaves the other's results.
 */
const SnapshotFiltersSearch = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return h.div.class(styles.search).children(SnapshotFiltersText(h, options), SnapshotFiltersScenes(h, options));
};

/**
 * The Snapshot Finder's filters, a search form on the Studio's {@link Form}: a search field with the scene chips
 * and each filter a labelled choice, which apply as soon as they change, and the search words and the camera model,
 * which apply as they are typed, so its submit sends nothing; without JavaScript, Enter in a text box submits every
 * filter, the chosen scene included, to the Snapshot Finder's address. Every filter is judged from the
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
          SnapshotFiltersSearch(h, options),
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
          SnapshotFiltersDefaults(h, options),
          h.p.class(styles.note).children('Only photographs taken in the last five years, by their capture date, are shown.'),
        );
    },
  });
};
