import { Array, Function, Match, Option, Order, pipe, Predicate, Schema, type SchemaAST, SchemaRepresentation } from 'effect';

/**
 * One end of the range a number is checked within, and whether the end itself is left out (`isGreaterThan`).
 */
export interface End {
  readonly exclusive: boolean;
  readonly value: number;
}

/**
 * The range a number is checked within.
 */
export interface Range {
  readonly highest: End;
  readonly lowest: End;
}

/**
 * The ends one check bounds a number by, either left open where the check gives none.
 */
interface Bounds {
  readonly highest?: End;
  readonly lowest?: End;
}

/**
 * An end of a range, included unless the check leaves it out.
 */
export const endAt = (value: number, exclusive: boolean | undefined): End => {
  return {
    exclusive: exclusive === true,
    value,
  };
};

/**
 * Reads the ends one kind of Effect's checks bounds a number by, from the representation it keeps, by the reviver that
 * restores it: its id and the schema of its payload.
 */
const boundsBy = <Payload>(reviver: SchemaRepresentation.FilterReviver<Payload>, boundsOf: (payload: Payload) => Bounds) => {
  const decode = Schema.decodeUnknownOption(reviver.payloadSchema);

  return ({ id, payload }: SchemaRepresentation.RepresentationAnnotation) => {
    return pipe(
      Option.liftPredicate(payload, () => {
        return id === reviver.id;
      }),
      Option.flatMap(decode),
      Option.map(boundsOf),
    );
  };
};

/**
 * Every kind of Effect's checks that bounds a number, each read by its reviver.
 */
const BOUNDING_CHECKS = [
  boundsBy(SchemaRepresentation.isBetweenReviver, ({ exclusiveMaximum, exclusiveMinimum, maximum, minimum }) => {
    return {
      highest: endAt(maximum, exclusiveMaximum),
      lowest: endAt(minimum, exclusiveMinimum),
    };
  }),
  boundsBy(SchemaRepresentation.isGreaterThanOrEqualToReviver, ({ minimum }) => {
    return {
      lowest: endAt(minimum, false),
    };
  }),
  boundsBy(SchemaRepresentation.isGreaterThanReviver, ({ exclusiveMinimum }) => {
    return {
      lowest: endAt(exclusiveMinimum, true),
    };
  }),
  boundsBy(SchemaRepresentation.isLessThanOrEqualToReviver, ({ maximum }) => {
    return {
      highest: endAt(maximum, false),
    };
  }),
  boundsBy(SchemaRepresentation.isLessThanReviver, ({ exclusiveMaximum }) => {
    return {
      highest: endAt(exclusiveMaximum, true),
    };
  }),
];

/**
 * The bounds every check of a number gives, a group's checks each read in turn.
 */
const boundsOfCheck = (check: SchemaAST.Check<unknown>): readonly Bounds[] => {
  return Match.value(check).pipe(
    Match.tag('FilterGroup', (group) => {
      return Array.flatMap(group.checks, boundsOfCheck);
    }),
    Match.tag('Filter', (filter) => {
      return Option.match(Option.fromNullishOr(filter.annotations?.representation), {
        onNone: Function.constant([]),
        onSome: (representation) => {
          return Array.getSomes(
            Array.map(BOUNDING_CHECKS, (read) => {
              return read(representation);
            }),
          );
        },
      });
    }),
    Match.exhaustive,
  );
};

/**
 * An excluded end ranked over an included one at the same number, as the tighter.
 */
const BY_EXCLUSION = Order.mapInput(Order.Boolean, (end: End) => {
  return end.exclusive;
});

/**
 * Ends at the bottom of a range by how tightly they bound it, the tightest greatest: the higher, an excluded end where
 * both are the same number.
 */
const LOWEST_BY_TIGHTNESS = Order.combine(
  Order.mapInput(Order.Number, (end: End) => {
    return end.value;
  }),
  BY_EXCLUSION,
);

/**
 * Ends at the top of a range by how tightly they bound it, the tightest greatest: the lower, an excluded end where both
 * are the same number.
 */
const HIGHEST_BY_TIGHTNESS = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (end: End) => {
    return end.value;
  }),
  BY_EXCLUSION,
);

/**
 * The tightest of the ends the bounds give at one side, the open end where none gives one.
 */
const tightestEnd = (ends: readonly (End | undefined)[], order: Order.Order<End>, open: number) => {
  const given: readonly End[] = Array.filter(ends, Predicate.isNotUndefined);

  return pipe(
    given,
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map(Array.max(order)),
    Option.getOrElse(() => {
      return endAt(open, false);
    }),
  );
};

/**
 * An end of the client's range as the check words it, an end the client leaves out marked so: the guard's ends are
 * always taken, so such an end differs from the guard's at the same number.
 */
const endWorded = ({ exclusive, value }: End) => {
  if (exclusive) {
    return `${value} (left out)`;
  }

  return `${value}`;
};

/**
 * A range of the client as the check words it beside the guard's (`0 to 1`), any number where none bounds it.
 */
export const rangeWorded = (range: Option.Option<Range>) => {
  return Option.match(range, {
    onNone: Function.constant('any number'),
    onSome: ({ highest, lowest }) => {
      return `${endWorded(lowest)} to ${endWorded(highest)}`;
    },
  });
};

/**
 * The range every check of a number bounds it within, each end the tightest any check gives (`isBetween`,
 * `isGreaterThan`, `isGreaterThanOrEqualTo`, `isLessThan`, `isLessThanOrEqualTo`, each read by its reviver); none
 * where no check bounds it.
 */
export const rangeOf = (checks: readonly SchemaAST.Check<unknown>[]): Option.Option<Range> => {
  return pipe(
    Array.flatMap(checks, boundsOfCheck),
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map((bounds) => {
      return {
        highest: tightestEnd(
          Array.map(bounds, ({ highest }) => {
            return highest;
          }),
          HIGHEST_BY_TIGHTNESS,
          Number.POSITIVE_INFINITY,
        ),
        lowest: tightestEnd(
          Array.map(bounds, ({ lowest }) => {
            return lowest;
          }),
          LOWEST_BY_TIGHTNESS,
          Number.NEGATIVE_INFINITY,
        ),
      };
    }),
  );
};
