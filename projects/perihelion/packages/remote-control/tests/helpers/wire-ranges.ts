import { Array, Function, Match, Option, Order, pipe, Predicate, Result, Schema, type SchemaAST, SchemaRepresentation } from 'effect';

import { upToComposedLengthReviver } from '#src/shared/model/measure-range.ts';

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
 * What one check of a number gives: the ends it bounds the number by, or what about it the check cannot read.
 */
type Reading = Result.Result<Bounds, string>;

/**
 * Reads the ends one kind of Effect's checks bounds a number by, from the representation it keeps, by the reviver that
 * restores it: its id and the schema of its payload. None where the representation is another check's; a payload under
 * the check's id that does not decode is named, since the check could bound the number in a way not read.
 */
const boundsBy = <Payload>(reviver: SchemaRepresentation.FilterReviver<Payload>, boundsOf: (payload: Payload) => Bounds) => {
  const decode = Schema.decodeUnknownOption(reviver.payloadSchema);

  return ({ id, payload }: SchemaRepresentation.RepresentationAnnotation): Option.Option<Reading> => {
    return pipe(
      Option.liftPredicate(payload, () => {
        return id === reviver.id;
      }),
      Option.map((written) => {
        return pipe(
          decode(written),
          Option.map(boundsOf),
          Result.fromOption(() => {
            return `a check ${id} whose representation does not decode`;
          }),
        );
      }),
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
 * Every kind of Effect's checks that bounds how many characters a text has, each read by its reviver.
 */
const LENGTH_CHECKS = [
  boundsBy(SchemaRepresentation.isBetweenLengthReviver, ({ maximum, minimum }) => {
    return {
      highest: endAt(maximum, false),
      lowest: endAt(minimum, false),
    };
  }),
  boundsBy(upToComposedLengthReviver, ({ maximum }) => {
    return {
      highest: endAt(maximum, false),
      lowest: endAt(1, false),
    };
  }),
  boundsBy(SchemaRepresentation.isMinLengthReviver, ({ minLength }) => {
    return {
      lowest: endAt(minLength, false),
    };
  }),
  boundsBy(SchemaRepresentation.isMaxLengthReviver, ({ maxLength }) => {
    return {
      highest: endAt(maxLength, false),
    };
  }),
];

/**
 * What to read of the checks of a kind of value: the checks that bound it, and what is said of a check that keeps no
 * representation, which could bound the value in a way not read.
 */
interface BoundedKind {
  readonly bounding: typeof BOUNDING_CHECKS;
  readonly unrepresented: string;
}

/**
 * A number, bounded by its ends.
 */
const NUMBER: BoundedKind = {
  bounding: BOUNDING_CHECKS,
  unrepresented: 'a check of a number with no representation',
};

/**
 * A text, bounded by how many characters it has.
 */
const TEXT: BoundedKind = {
  bounding: LENGTH_CHECKS,
  unrepresented: 'a check of a text with no representation',
};

/**
 * What every check of a value of a kind gives, a group's checks each read in turn: a check whose representation is no
 * bounding check's (`isFinite`, `isInt`, a text's pattern) gives nothing.
 */
const readingsOf = (checks: readonly SchemaAST.Check<unknown>[], { bounding, unrepresented }: BoundedKind): readonly Reading[] => {
  /**
   * What one check gives.
   */
  const readingsOfCheck = (check: SchemaAST.Check<unknown>): readonly Reading[] => {
    return Match.value(check).pipe(
      Match.tag('FilterGroup', (group) => {
        return Array.flatMap(group.checks, readingsOfCheck);
      }),
      Match.tag('Filter', (filter) => {
        return Option.match(Option.fromNullishOr(filter.annotations?.representation), {
          onNone: () => {
            return [Result.fail(unrepresented)];
          },
          onSome: (representation) => {
            return Array.getSomes(
              Array.map(bounding, (read) => {
                return read(representation);
              }),
            );
          },
        });
      }),
      Match.exhaustive,
    );
  };

  return Array.flatMap(checks, readingsOfCheck);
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
 * The range bounds give, each end the tightest any of them gives; none where none bounds the number.
 */
const rangeOf = (bounds: readonly Bounds[]): Option.Option<Range> => {
  return pipe(
    bounds,
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map((given) => {
      return {
        highest: tightestEnd(
          Array.map(given, ({ highest }) => {
            return highest;
          }),
          HIGHEST_BY_TIGHTNESS,
          Number.POSITIVE_INFINITY,
        ),
        lowest: tightestEnd(
          Array.map(given, ({ lowest }) => {
            return lowest;
          }),
          LOWEST_BY_TIGHTNESS,
          Number.NEGATIVE_INFINITY,
        ),
      };
    }),
  );
};

/**
 * Whether a check of a number refuses a fraction (`isInt`), alone or in a group.
 */
const refusesFractions = (check: SchemaAST.Check<unknown>): boolean => {
  return Match.value(check).pipe(
    Match.tag('FilterGroup', (group) => {
      return Array.some(group.checks, refusesFractions);
    }),
    Match.tag('Filter', (filter) => {
      return filter.annotations?.representation?.id === SchemaRepresentation.isIntReviver.id;
    }),
    Match.exhaustive,
  );
};

/**
 * What the checks of a text give: how many characters they take (`isBetweenLength`, `isMinLength`, `isMaxLength`), none
 * where none bounds it, and what about any of them the check cannot read. A pattern bounds a text too, in a way that is
 * not read here: a name's is compared by the tests of its schema.
 */
export const lengthRead = (checks: readonly SchemaAST.Check<unknown>[]) => {
  const readings = readingsOf(checks, TEXT);

  return {
    length: rangeOf(Array.getSuccesses(readings)),
    unread: Array.getFailures(readings),
  };
};

/**
 * What the checks of a number give: the range they bound it within (`isBetween`, `isGreaterThan`,
 * `isGreaterThanOrEqualTo`, `isLessThan`, `isLessThanOrEqualTo`, each read by its reviver), none where none bounds it,
 * whether they take whole numbers alone, and what about any of them the check cannot read.
 */
export const checksRead = (checks: readonly SchemaAST.Check<unknown>[]) => {
  const readings = readingsOf(checks, NUMBER);

  return {
    isWhole: Array.some(checks, refusesFractions),
    range: rangeOf(Array.getSuccesses(readings)),
    unread: Array.getFailures(readings),
  };
};
