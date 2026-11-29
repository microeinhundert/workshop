import { DEFAULT_SNAPSHOT_FILTERS } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { Array, Function, Option, Predicate, Schema, Struct } from 'effect';

import { type SnapshotFilterName, type SnapshotQuery, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * One choice of a filter: the value its address carries, empty for the filter's default, and how it reads.
 */
export interface SnapshotFilterOption {
  readonly label: string;
  readonly value: string;
}

/**
 * A filter the sidebar offers as a list of choices: its name, its label and its choices, the default first.
 */
export interface SnapshotFilterChoice {
  readonly label: string;
  readonly name: SnapshotFilterName;
  readonly options: readonly SnapshotFilterOption[];
}

/**
 * The filters the sidebar offers as choices, in the order it shows them.
 */
export const SNAPSHOT_FILTER_CHOICES: readonly SnapshotFilterChoice[] = [
  {
    label: 'Licence',
    name: 'licenceMode',
    options: [
      {
        label: 'Commercial use with changes (CC0, public domain, CC BY, CC BY-SA)',
        value: '',
      },
      {
        label: 'Noncommercial too (adds CC BY-NC, CC BY-NC-SA)',
        value: 'noncommercial',
      },
    ],
  },
  {
    label: 'Original size',
    name: 'minMegapixels',
    options: [
      {
        label: 'Any size',
        value: '',
      },
      {
        label: 'At least 2 MP',
        value: '2',
      },
      {
        label: 'At least 6 MP',
        value: '6',
      },
      {
        label: 'At least 12 MP',
        value: '12',
      },
      {
        label: 'At least 24 MP',
        value: '24',
      },
    ],
  },
  {
    label: 'Orientation',
    name: 'orientation',
    options: [
      {
        label: 'Any orientation',
        value: '',
      },
      {
        label: 'Landscape',
        value: 'landscape',
      },
      {
        label: 'Portrait',
        value: 'portrait',
      },
      {
        label: 'Square',
        value: 'square',
      },
    ],
  },
  {
    label: 'Aspect ratio',
    name: 'aspect',
    options: [
      {
        label: 'Any aspect ratio',
        value: '',
      },
      {
        label: '3:2',
        value: '3:2',
      },
      {
        label: '4:3',
        value: '4:3',
      },
      {
        label: '16:9',
        value: '16:9',
      },
      {
        label: '1:1',
        value: '1:1',
      },
    ],
  },
  {
    label: 'Camera',
    name: 'camera',
    options: [
      {
        label: 'Any camera',
        value: '',
      },
      {
        label: 'A camera',
        value: 'camera',
      },
      {
        label: 'A phone',
        value: 'phone',
      },
    ],
  },
  {
    label: 'Authenticity',
    name: 'authenticity',
    options: [
      {
        label: 'Reviewable: no AI, stylized or heavily processed photos',
        value: '',
      },
      {
        label: 'Only photos the creator declares straight out of camera',
        value: 'sooc-declared',
      },
    ],
  },
];

/**
 * Decodes the filters an address carries.
 */
const decodeQuery = Schema.decodeUnknownOption(SnapshotQuerySchema);

/**
 * The value of each filter's default as its address would carry it, which the address leaves out: empty for a filter
 * with no default.
 */
const DEFAULT_CHOICES: Readonly<Record<SnapshotFilterName, string>> = {
  aspect: DEFAULT_SNAPSHOT_FILTERS.aspect,
  authenticity: DEFAULT_SNAPSHOT_FILTERS.authenticity,
  camera: DEFAULT_SNAPSHOT_FILTERS.camera,
  cameraModel: '',
  licenceMode: DEFAULT_SNAPSHOT_FILTERS.licenceMode,
  minMegapixels: '',
  orientation: DEFAULT_SNAPSHOT_FILTERS.orientation,
};

/**
 * The query with one filter set to a value its address can carry; an empty value or a filter's default leaves the
 * filter out, and a value the filter does not take leaves the query as it is.
 */
export const withChoice = (query: SnapshotQuery, name: SnapshotFilterName, value: string): SnapshotQuery => {
  const rest = Struct.omit(query, [name]);

  if (value === '' || value === DEFAULT_CHOICES[name]) {
    return rest;
  }

  return Option.match(
    decodeQuery({
      [name]: value,
    }),
    {
      onNone: Function.constant(query),
      onSome: (choice) => {
        return Struct.assign(rest, choice);
      },
    },
  );
};

/**
 * The value a query holds for a filter as its address carries it, empty for the filter's default.
 */
export const choiceValue = (query: SnapshotQuery, name: SnapshotFilterName) => {
  return Option.match(Option.fromUndefinedOr(query[name]), {
    onNone: Function.constant(''),
    onSome: (value) => {
      return `${value}`;
    },
  });
};

/**
 * One way out of an empty search: what it relaxes, and the query without it.
 */
export interface SnapshotRelaxation {
  readonly label: string;
  readonly relaxed: SnapshotQuery;
}

/**
 * The label of a filter's current choice in a query.
 */
const choiceLabel = (choice: SnapshotFilterChoice, query: SnapshotQuery) => {
  const value = choiceValue(query, choice.name);

  return Option.match(
    Array.findFirst(choice.options, (option) => {
      return option.value === value;
    }),
    {
      onNone: Function.constant(value),
      onSome: (option) => {
        return option.label;
      },
    },
  );
};

/**
 * The relaxation of a typed camera model, if the query holds one.
 */
const modelRelaxation = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  return Option.match(Option.fromUndefinedOr(query.cameraModel), {
    onNone: Function.constant([]),
    onSome: (cameraModel) => {
      return [
        {
          label: `Drop the camera model “${cameraModel}”`,
          relaxed: withChoice(query, 'cameraModel', ''),
        },
      ];
    },
  });
};

/**
 * The relaxations a query offers when nothing passes: each filter it narrows, undone one at a time, and noncommercial
 * licences while it holds to commercial ones. The capture window and the strict authenticity and licence rules are
 * never relaxed.
 */
export const relaxationsOf = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  const narrowed = Array.filter(SNAPSHOT_FILTER_CHOICES, (choice) => {
    return choice.name !== 'licenceMode' && choiceValue(query, choice.name) !== '';
  });

  const filters = Array.map(narrowed, (choice): SnapshotRelaxation => {
    return {
      label: `Drop “${choiceLabel(choice, query)}”`,
      relaxed: withChoice(query, choice.name, ''),
    };
  });

  const model = modelRelaxation(query);

  if (Predicate.isNotUndefined(query.licenceMode)) {
    return [...filters, ...model];
  }

  return [
    ...filters,
    ...model,
    {
      label: 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)',
      relaxed: withChoice(query, 'licenceMode', 'noncommercial'),
    },
  ];
};
