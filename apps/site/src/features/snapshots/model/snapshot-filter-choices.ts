import { Array, Function, Match, Option, pipe, Predicate, Record, Schema, Struct } from 'effect';

import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { LOCATION_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-location-choices.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotFilterName, type SnapshotQuery, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The filters the sidebar offers as choices, in the order it shows them.
 */
export const SNAPSHOT_FILTER_CHOICES: readonly SnapshotFilterChoice[] = [
  ...LOCATION_FILTER_CHOICES,
  {
    label: 'Licence',
    name: 'licenceMode',
    options: [
      {
        label: 'Commercial use with changes (CC0, public domain, CC BY, CC BY-SA)',
        value: 'commercial',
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
        value: 'any',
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
        value: 'any',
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
        value: 'any',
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
        value: 'reviewable',
      },
      {
        label: 'Only photos the creator declares straight out of camera',
        value: 'sooc-declared',
      },
    ],
  },
];

/**
 * Decodes the filters an address carries; a filter it leaves out takes its default.
 */
const decodeQuery = Schema.decodeUnknownOption(SnapshotQuerySchema);

/**
 * Encodes filters as their address carries them.
 */
const encodeQuery = Schema.encodeOption(SnapshotQuerySchema);

/**
 * The filters with one of them set to a value its address can carry; an empty value takes the filter's default, and a
 * value the filter does not take leaves the filters as they are.
 */
export const withChoice = (query: SnapshotQuery, name: SnapshotFilterName, value: string): SnapshotQuery => {
  return pipe(
    encodeQuery(query),
    Option.map((encoded) => {
      return Struct.assign(Struct.omit(encoded, [name]), Record.singleton(name, value));
    }),
    Option.map(
      Record.filter((field) => {
        return field !== '';
      }),
    ),
    Option.flatMap(decodeQuery),
    Option.getOrElse(Function.constant(query)),
  );
};

/**
 * The value filters hold for one filter as its address carries it, empty for a filter that holds none.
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
 * One way out of an empty search: what it relaxes, and the filters without it.
 */
export interface SnapshotRelaxation {
  readonly label: string;
  readonly relaxed: SnapshotQuery;
}

/**
 * The value of a filter's default choice, as the search before a person narrows it holds it.
 */
const defaultValue = (choice: SnapshotFilterChoice) => {
  return choiceValue(DEFAULT_SNAPSHOT_QUERY, choice.name);
};

/**
 * The label of a filter's current choice.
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
 * Every constraint the search applies, as the empty gallery names them: the five-year capture window, each filter's
 * current choice, and the typed camera model, if any.
 */
export const constraintsOf = (query: SnapshotQuery): readonly string[] => {
  const choices = Array.map(SNAPSHOT_FILTER_CHOICES, (choice) => {
    return `${choice.label}: ${choiceLabel(choice, query)}`;
  });

  const model = pipe(
    Option.fromUndefinedOr(query.cameraModel),
    Option.map((cameraModel) => {
      return `Camera model: ${cameraModel}`;
    }),
    Option.toArray,
  );

  return ['Capture date: in the last five years', ...choices, ...model];
};

/**
 * The relaxation of a typed camera model, if the filters hold one.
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
 * The relaxation that includes noncommercial licences, while the filters allow only commercial ones.
 */
const licenceRelaxation = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  return Match.value(query.licenceMode).pipe(
    Match.when('noncommercial', Function.constant([])),
    Match.orElse(() => {
      return [
        {
          label: 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)',
          relaxed: withChoice(query, 'licenceMode', 'noncommercial'),
        },
      ];
    }),
  );
};

/**
 * The relaxation that includes locations inferred from categories and tags, while a country or a place is asked for
 * and only the camera's coordinates and capture-location metadata count. A location nothing supports is never let in.
 */
const locationRelaxation = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  const isAsking = Predicate.isNotUndefined(query.country) || Predicate.isNotUndefined(query.place);

  if (!isAsking || query.locationEvidence !== 'strict') {
    return [];
  }

  return [
    {
      label: 'Include locations inferred from categories and tags',
      relaxed: withChoice(query, 'locationEvidence', 'with-inferred'),
    },
  ];
};

/**
 * The filters whose non-default choice widens the search (noncommercial licences, inferred locations): a relaxation
 * includes them, and never drops them.
 */
const WIDENED_BY_RELAXATION: readonly SnapshotFilterName[] = ['licenceMode', 'locationEvidence'];

/**
 * The relaxations filters offer when nothing passes: each filter that narrows the search, set back to its default one
 * at a time, the typed camera model dropped, and noncommercial licences included while only commercial ones are. The
 * capture window and the strict authenticity and licence rules are never relaxed.
 */
export const relaxationsOf = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  const narrowed = Array.filter(SNAPSHOT_FILTER_CHOICES, (choice) => {
    return !Array.contains(WIDENED_BY_RELAXATION, choice.name) && choiceValue(query, choice.name) !== defaultValue(choice);
  });

  const filters = Array.map(narrowed, (choice): SnapshotRelaxation => {
    return {
      label: `Drop “${choiceLabel(choice, query)}”`,
      relaxed: withChoice(query, choice.name, defaultValue(choice)),
    };
  });

  return [...filters, ...modelRelaxation(query), ...licenceRelaxation(query), ...locationRelaxation(query)];
};
