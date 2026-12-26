import { Array, Function, Match, Option, pipe, Record, Struct } from 'effect';

import type { WireField } from '#tests/helpers/wire-leaves.ts';
import type { End, Range } from '#tests/helpers/wire-ranges.ts';

/**
 * What tells the fields of a path apart that are no forms of one: what they take, whole numbers or any where they are
 * numbers, and the path.
 */
const keyOf = (field: WireField) => {
  return Match.value(field).pipe(
    Match.when(
      {
        kind: 'number',
      },
      ({ isWhole, kind, mayBeOff, path }) => {
        return `${kind} ${isWhole} ${mayBeOff} ${path}`;
      },
    ),
    Match.orElse(({ kind, path }) => {
      return `${kind} ${path}`;
    }),
  );
};

/**
 * The wider of two ends of a range, by whether the first lies further out than the second; the end the range takes
 * itself where both are the same number.
 */
const widerEnd = (one: End, other: End, isFurther: (value: number, than: number) => boolean) => {
  if (isFurther(one.value, other.value)) {
    return one;
  }

  if (one.value === other.value && !one.exclusive) {
    return one;
  }

  return other;
};

/**
 * The range that takes what either of two takes, none where one of them takes any number.
 */
const widened = (one: Option.Option<Range>, other: Option.Option<Range>): Option.Option<Range> => {
  return Option.zipWith(one, other, (first, second) => {
    return {
      highest: widerEnd(first.highest, second.highest, (value, than) => {
        return value > than;
      }),
      lowest: widerEnd(first.lowest, second.lowest, (value, than) => {
        return value < than;
      }),
    };
  });
};

/**
 * Two forms of a field as one, which takes what either takes.
 */
const mergedWith = (one: WireField, other: WireField): WireField => {
  return Match.value([one, other]).pipe(
    Match.withReturnType<WireField>(),
    Match.when([{ kind: 'number' }, { kind: 'number' }], ([first, second]) => {
      return Struct.assign(first, {
        range: widened(first.range, second.range),
      });
    }),
    Match.when([{ kind: 'literals' }, { kind: 'literals' }], ([first, second]) => {
      return Struct.assign(first, {
        literals: Array.dedupe([...first.literals, ...second.literals]),
      });
    }),
    Match.orElse(Function.constant(one)),
  );
};

/**
 * The fields of a command, those that several forms of a choice have (an effect's `Amount`, of each kind's own range)
 * each as one field, which takes what any of the forms takes, as the guard's table declares it.
 */
export const mergedFields = (fields: readonly WireField[]) => {
  return pipe(
    Array.groupBy(fields, keyOf),
    Record.values,
    Array.map(([first, ...others]) => {
      return Array.reduce(others, first, mergedWith);
    }),
  );
};
