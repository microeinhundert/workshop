import { Array, Option } from 'effect';

import { choiceLabel, choiceValue, defaultValue } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { SNAPSHOT_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-filter-table.ts';
import { sceneLabel } from '#src/features/snapshots/model/snapshot-words.ts';
import type { SnapshotFilterName, SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * A filter the search is narrowed by, as the page's heading shows it: the filter's name, and how it reads.
 */
export interface ActiveFilter {
  readonly label: string;
  readonly name: SnapshotFilterName;
}

/**
 * The filters whose choice reads on its own, as a country or a place does; every other choice is named by its filter.
 */
const SELF_EXPLAINING: readonly SnapshotFilterName[] = ['camera', 'country', 'minMegapixels', 'orientation', 'place', 'setting'];

/**
 * The filter of a name that reads as the words that name it, none while it has none.
 */
const wordsFilter = (name: SnapshotFilterName, label: Option.Option<string>): readonly ActiveFilter[] => {
  return Array.map(Option.toArray(label), (words) => {
    return {
      label: words,
      name,
    };
  });
};

/**
 * The free text a person typed, then the scene they chose, as the words that name each.
 */
const wordsOf = (query: SnapshotQuery): readonly ActiveFilter[] => {
  return [
    ...wordsFilter(
      'text',
      Option.map(Option.fromUndefinedOr(query.text), (text) => {
        return `“${text}”`;
      }),
    ),
    ...wordsFilter('scene', Option.map(Option.fromUndefinedOr(query.scene), sceneLabel)),
  ];
};

/**
 * The camera model a person typed, as the words that name it.
 */
const modelOf = (query: SnapshotQuery): readonly ActiveFilter[] => {
  return wordsFilter(
    'cameraModel',
    Option.map(Option.fromUndefinedOr(query.cameraModel), (model) => {
      return `Camera model: ${model}`;
    }),
  );
};

/**
 * The filters whose choice differs from the search's default, in the order the filters list them, each with its choice
 * as its label.
 */
const choicesOf = (query: SnapshotQuery): readonly ActiveFilter[] => {
  return Array.flatMap(SNAPSHOT_FILTER_CHOICES, (choice): readonly ActiveFilter[] => {
    if (choiceValue(query, choice.name) === defaultValue(choice)) {
      return [];
    }

    if (Array.contains(SELF_EXPLAINING, choice.name)) {
      return [
        {
          label: choiceLabel(choice, query),
          name: choice.name,
        },
      ];
    }

    return [
      {
        label: `${choice.label}: ${choiceLabel(choice, query)}`,
        name: choice.name,
      },
    ];
  });
};

/**
 * What narrows the search, for the page's heading to show: the words a person typed, the scene they chose, each filter
 * that is not at its default and the camera model they typed, in that order, none while the search is the default one.
 */
export const activeFiltersOf = (query: SnapshotQuery): readonly ActiveFilter[] => {
  return [...wordsOf(query), ...choicesOf(query), ...modelOf(query)];
};
