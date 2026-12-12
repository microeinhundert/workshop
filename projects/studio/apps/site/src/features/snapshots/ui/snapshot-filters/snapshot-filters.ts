import type { Html } from '@effect/ui/html';
import { SceneSchema } from '@microeinhundert/studio-image-search/shared/model/scene.ts';
import { MAX_TEXT_LENGTH } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { ChipGroup, type ChipGroupItem } from '@microeinhundert/studio-ui/shared/ui/chip-group/chip-group.ts';
import { FORM_FIELD_CONTROL, FormField } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';
import { SelectControl } from '@microeinhundert/studio-ui/shared/ui/select/select.ts';
import { Array, Option, pipe } from 'effect';

import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { choiceValue } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { SNAPSHOT_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-filter-table.ts';
import { sceneLabel } from '#src/features/snapshots/model/snapshot-words.ts';
import { SNAPSHOT_FILTER_ICONS } from '#src/features/snapshots/ui/snapshot-filters/snapshot-filter-icons.ts';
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
 * Options of {@link SnapshotFilters}.
 */
export interface SnapshotFiltersOptions<Msg> {
  /**
   * The message a changed filter sends.
   */
  readonly onChange: (change: SnapshotFilterChange) => Msg;
  /**
   * The message that asks for the popup of a filter's select to close.
   */
  readonly onCloseChoice: (name: SnapshotFilterName) => Msg;
  /**
   * The message that asks for the popup of a filter's select to open.
   */
  readonly onOpenChoice: (name: SnapshotFilterName) => Msg;
  /**
   * The message that saves the filters as the person's defaults.
   */
  readonly onSaveDefaults: Msg;
  /**
   * The message that asks to show the results.
   */
  readonly onSubmit: Msg;
  /**
   * The query the filters show, whether it is what the person saved as their defaults already and which select's popup
   * is open.
   */
  readonly props: {
    readonly isSavedAsDefaults: boolean;
    readonly openChoice: Option.Option<SnapshotFilterName>;
    readonly query: SnapshotQuery;
  };
}

/**
 * Options of {@link SnapshotFiltersChoice}: the filters' options, with the choice it draws added to the filters' props.
 */
interface SnapshotFiltersChoiceOptions<Msg> extends Omit<SnapshotFiltersOptions<Msg>, 'props'> {
  /**
   * The filters' props and the choice it draws.
   */
  readonly props: SnapshotFiltersOptions<Msg>['props'] & {
    readonly choice: SnapshotFilterChoice;
  };
}

/**
 * One filter as a {@link SelectControl} with the list of its choices, its current one chosen and its own icon in front.
 */
const SnapshotFiltersChoice = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersChoiceOptions<Msg>) => {
  const { choice, openChoice, query } = options.props;
  const { name } = choice;

  return SelectControl(h, {
    icon: SNAPSHOT_FILTER_ICONS.get(name)(h),
    key: name,
    onClose: options.onCloseChoice(name),
    onOpen: options.onOpenChoice(name),
    onPick: (value) => {
      return options.onChange({
        name,
        value,
      });
    },
    props: {
      items: choice.options,
      label: choice.label,
      name,
      open: Option.contains(openChoice, name),
      value: choiceValue(query, name),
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
    icon: SNAPSHOT_FILTER_ICONS.get('cameraModel')(h),
    key: 'cameraModel',
    props: {
      label: 'Camera model',
    },
  });
};

/**
 * The text box of the free text a person types, in German or English, passed to the providers as typed, which takes the
 * focus as the dialog opens: each keystroke writes the address, and the page's query waits for the typing to pause
 * before it searches.
 */
const SnapshotFiltersText = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          autofocus: '',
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
    icon: SNAPSHOT_FILTER_ICONS.get('text')(h),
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
  return h.div.class(styles.scenes).children(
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
 * What the button that saves the filters as the person's defaults says: that they are saved already, or what a press
 * does.
 */
const defaultsLabel = (isSavedAsDefaults: boolean) => {
  if (isSavedAsDefaults) {
    return 'Saved as your defaults';
  }

  return 'Save as my defaults';
};

/**
 * The foot of the form: the button that keeps the filters, the licence mode among them, as the defaults of every search
 * whose address names no filter, which rests while they are the defaults already, and the button that closes the dialog
 * on the results the filters already show.
 */
const SnapshotFiltersActions = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  const { isSavedAsDefaults } = options.props;

  return h.div.class(styles.foot).children(
    h.div.class(styles.actions).children(
      ButtonControl(h, {
        onPress: options.onSaveDefaults,
        props: {
          disabled: isSavedAsDefaults,
          type: 'button',
          variant: 'secondary',
        },
      }).children(defaultsLabel(isSavedAsDefaults)),
      ButtonControl(h, {
        props: {
          type: 'submit',
          variant: 'primary',
        },
      }).children('Show results'),
    ),
  );
};

/**
 * The choices of the filters in two columns, each a select, and the camera model after them.
 */
const SnapshotFiltersFields = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return h.div.class(styles.fields).children(
    ...Array.map(SNAPSHOT_FILTER_CHOICES, (choice) => {
      return SnapshotFiltersChoice(h, {
        ...options,
        props: {
          ...options.props,
          choice,
        },
      });
    }),
    SnapshotFiltersModel(h, options),
  );
};

/**
 * The Snapshot Finder's filters, a search form on the Studio's {@link FormControl}: a search field with the scene
 * chips, then each filter a labelled select with an icon of its own, which apply as soon as they change, and the search
 * words and the camera model, which apply as they are typed, so submitting the form only asks to show the results;
 * without JavaScript, Enter in a text box submits every filter, the chosen scene included, to the Snapshot Finder's
 * address. Every filter is judged from the snapshot's evidence; the five-year capture window always holds.
 */
export const SnapshotFilters = <Msg>(h: Html.H<Msg>, options: SnapshotFiltersOptions<Msg>) => {
  return FormControl(h, {
    onSubmit: () => {
      return options.onSubmit;
    },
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
        .children(h.div.class(styles.search).children(SnapshotFiltersText(h, options), SnapshotFiltersScenes(h, options)), SnapshotFiltersFields(h, options), SnapshotFiltersActions(h, options));
    },
  });
};
