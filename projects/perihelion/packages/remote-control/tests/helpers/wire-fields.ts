import { Array, Function, Match, Option, Schema, SchemaAST } from 'effect';

/**
 * The bounds the check of a number allows, either end open where the check gives none.
 */
const Bounds = Schema.Struct({
  maximum: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
});

/**
 * The ids of Effect's checks that bound a number.
 */
const BOUNDING_CHECKS: readonly string[] = ['effect/schema/isBetween', 'effect/schema/isGreaterThanOrEqualTo', 'effect/schema/isLessThanOrEqualTo'];

/**
 * The range a number is checked within.
 */
interface Range {
  readonly highest: number;
  readonly lowest: number;
}

/**
 * A field of a command as the client writes it, by its path from the function's name, an optional field's repeated
 * name taken once (`SetFixtures.Command.Fixtures[].Parameters.Pan`): a number with the range its checks give, none
 * where it takes any finite number, or one of a set of names.
 */
export type WireField =
  | {
      readonly kind: 'literals';
      readonly literals: readonly string[];
      readonly path: string;
    }
  | {
      readonly kind: 'number';
      readonly path: string;
      readonly range: Option.Option<Range>;
    };

/**
 * The range one check bounds a number within, none where it bounds nothing.
 */
const rangeOfCheck = (check: SchemaAST.Check<unknown>): Option.Option<Range> => {
  return Match.value(check).pipe(
    Match.tag('FilterGroup', (group) => {
      return Array.findFirst(group.checks, rangeOfCheck);
    }),
    Match.tag('Filter', (filter) => {
      return Option.flatMap(Option.fromNullishOr(filter.annotations?.representation), ({ id, payload }) => {
        return Option.map(
          Option.filter(Schema.decodeUnknownOption(Bounds)(payload), () => {
            return Array.contains(BOUNDING_CHECKS, id);
          }),
          (bounds) => {
            return {
              highest: bounds.maximum ?? Number.POSITIVE_INFINITY,
              lowest: bounds.minimum ?? Number.NEGATIVE_INFINITY,
            };
          },
        );
      });
    }),
    Match.exhaustive,
  );
};

/**
 * Where a field sits: its path, and the name it is written under (an optional field's wrapper repeats it).
 */
interface Place {
  readonly name: string;
  readonly path: string;
}

/**
 * Reads the fields under a node of an encoded schema at a place.
 */
type Walk = (ast: SchemaAST.AST, place: Place) => readonly WireField[];

/**
 * The fields of an object, an object whose one field repeats the name it is written under taken as that field (the
 * `TOptional` of Remote Control).
 */
const objectFields = (ast: SchemaAST.Objects, place: Place, fieldsAt: Walk): readonly WireField[] => {
  const repeated = Array.findFirst(ast.propertySignatures, (property) => {
    return ast.propertySignatures.length === 1 && property.name === place.name;
  });

  return Option.match(repeated, {
    onNone: () => {
      return Array.flatMap(ast.propertySignatures, (property) => {
        return fieldsAt(property.type, {
          name: String(property.name),
          path: `${place.path}.${String(property.name)}`,
        });
      });
    },
    onSome: (property) => {
      return fieldsAt(property.type, place);
    },
  });
};

/**
 * The fields of a union: one of a set of names where every member is a literal, otherwise each member's fields.
 */
const unionFields = (ast: SchemaAST.Union, place: Place, fieldsAt: Walk): readonly WireField[] => {
  const literals = Array.filter(ast.types, SchemaAST.isLiteral);

  if (literals.length === ast.types.length) {
    return [
      {
        kind: 'literals',
        literals: Array.map(literals, ({ literal }) => {
          return String(literal);
        }),
        path: place.path,
      },
    ];
  }

  return Array.flatMap(ast.types, (member) => {
    return fieldsAt(member, place);
  });
};

/**
 * The fields under a node of an encoded schema.
 */
const fieldsAt: Walk = (ast, place) => {
  return Match.value(ast).pipe(
    Match.tag('Objects', (objects) => {
      return objectFields(objects, place, fieldsAt);
    }),
    Match.tag('Arrays', (arrays) => {
      return Array.flatMap(arrays.rest, (element) => {
        return fieldsAt(element, {
          name: '',
          path: `${place.path}[]`,
        });
      });
    }),
    Match.tag('Union', (union) => {
      return unionFields(union, place, fieldsAt);
    }),
    Match.tag('Number', (number): readonly WireField[] => {
      return [
        {
          kind: 'number',
          path: place.path,
          range: Array.findFirst(number.checks ?? [], rangeOfCheck),
        },
      ];
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The numbers among the fields, by their paths and ranges.
 */
export const wireNumbers = (fields: readonly WireField[]) => {
  return Array.getSomes(
    Array.map(fields, (field) => {
      return Match.value(field).pipe(
        Match.discriminators('kind')({
          literals: () => {
            return Option.none();
          },
          number: Option.some,
        }),
        Match.exhaustive,
      );
    }),
  );
};

/**
 * The names the field at a path takes, none where it is no set of names.
 */
export const wireNames = (fields: readonly WireField[], path: string) => {
  const atPath = Array.filter(fields, (field) => {
    return field.path === path;
  });

  return Array.flatMap(atPath, (field) => {
    return Match.value(field).pipe(
      Match.discriminators('kind')({
        literals: ({ literals }) => {
          return literals;
        },
        number: Function.constant([]),
      }),
      Match.exhaustive,
    );
  });
};

/**
 * The fields of a command as the client writes it, by their paths from the function's name.
 */
export const wireFields = (functionName: string, schema: Schema.Top) => {
  return fieldsAt(SchemaAST.toEncoded(schema.ast), {
    name: 'Command',
    path: `${functionName}.Command`,
  });
};
