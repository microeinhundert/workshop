import { Array, Function, Match, Option, pipe, Record, Schema, Struct } from 'effect';

import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { SNAPSHOT_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-filter-table.ts';
import { locationRelaxationOf } from '#src/features/snapshots/model/snapshot-location-relaxation.ts';
import type { SnapshotRelaxation } from '#src/features/snapshots/model/snapshot-relaxation.ts';
import { wordConstraintsOf, wordRelaxationsOf } from '#src/features/snapshots/model/snapshot-words.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotFilterName, type SnapshotQuery, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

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
 * The value of a filter's default choice, as the search before a person narrows it holds it.
 */
export const defaultValue = (choice: SnapshotFilterChoice) => {
  return choiceValue(DEFAULT_SNAPSHOT_QUERY, choice.name);
};

/**
 * The label of a filter's current choice.
 */
export const choiceLabel = (choice: SnapshotFilterChoice, query: SnapshotQuery) => {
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

  return ['Capture date: in the last five years', ...choices, ...model, ...wordConstraintsOf(query)];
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
          relaxed: Struct.omit(query, ['cameraModel']),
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

  return [...filters, ...modelRelaxation(query), ...wordRelaxationsOf(query), ...licenceRelaxation(query), ...locationRelaxationOf(query)];
};
