import { Array, Function, Match, Option, Predicate, Result, type Schema, SchemaAST, SchemaRepresentation } from 'effect';

import { checksRead, endAt, type Range } from '#tests/helpers/wire-ranges.ts';

/**
 * A field of a command as the client writes it, by its path from the function's name, an optional field's repeated name
 * taken once (`SetFixtures.Command.Fixtures[].Parameters.Pan`): a number with the range its checks give, none where it
 * takes any finite number, and whether it takes whole numbers alone, one of a set of names, any other text, or a node
 * that could hold a number the check cannot read.
 */
export type WireField =
  | {
      readonly isWhole: boolean;
      readonly kind: 'number';
      readonly path: string;
      readonly range: Option.Option<Range>;
    }
  | {
      readonly kind: 'literals';
      readonly literals: readonly string[];
      readonly path: string;
    }
  | {
      readonly kind: 'text';
      readonly path: string;
    }
  | {
      readonly kind: 'unreadable';
      readonly path: string;
      readonly what: string;
    };

/**
 * Where a field sits: its path, and the name it is written under (an optional field's wrapper repeats it).
 */
interface Place {
  readonly name: string;
  readonly path: string;
}

/**
 * The fields of a node that holds no number.
 */
const NO_FIELDS: readonly WireField[] = [];

/**
 * Reads the fields under a node of an encoded schema at a place.
 */
type Walk = (ast: SchemaAST.AST, place: Place) => readonly WireField[];

/**
 * A node at a place that could hold a number the check cannot read.
 */
const unreadableAt = (place: Place, what: string): readonly WireField[] => {
  return [
    {
      kind: 'unreadable',
      path: place.path,
      what,
    },
  ];
};

/**
 * Whether a check refuses every key of an object but one name, as `Schema.isPropertyNames(Schema.Literal(name))` does,
 * read from the representation it keeps.
 */
const refusesAllBut = (name: string) => {
  return (check: SchemaAST.Check<unknown>) => {
    const representation: SchemaRepresentation.CheckRepresentationAnnotation<SchemaAST.AST> | undefined = check.annotations?.representation;

    return (
      representation?.id === SchemaRepresentation.isPropertyNamesReviver.id &&
      Array.some(representation.schemas ?? [], (keys) => {
        return SchemaAST.isLiteral(keys) && keys.literal === name;
      })
    );
  };
};

/**
 * The fields of an object, an object of one field that repeats the name it is written under, and that a check keeps to
 * that one key, taken as that field (the `TOptional` of Remote Control, whose rest record holds only keys its check
 * refuses). Any other object with an index signature could hold a number under a key the check cannot name, and is
 * named as unreadable.
 */
const objectFields = (ast: SchemaAST.Objects, place: Place, fieldsAt: Walk): readonly WireField[] => {
  const keptToOneKey = ast.propertySignatures.length === 1 && Array.some(ast.checks ?? [], refusesAllBut(place.name));

  const repeated = Array.findFirst(ast.propertySignatures, (property) => {
    return property.name === place.name;
  }).pipe(Option.filter(Function.constant(keptToOneKey)));

  return Option.match(repeated, {
    onNone: () => {
      const indexed = Array.isReadonlyArrayNonEmpty(ast.indexSignatures) ? unreadableAt(place, 'an object with an index signature') : [];

      return [
        ...indexed,
        ...Array.flatMap(ast.propertySignatures, (property) => {
          return fieldsAt(property.type, {
            name: String(property.name),
            path: `${place.path}.${String(property.name)}`,
          });
        }),
      ];
    },
    onSome: (property) => {
      return fieldsAt(property.type, place);
    },
  });
};

/**
 * The fields of an array: a tuple's elements by their index, the rest's by `[]`.
 */
const arrayFields = (ast: SchemaAST.Arrays, place: Place, fieldsAt: Walk): readonly WireField[] => {
  const elements = Array.flatMap(ast.elements, (element, index) => {
    return fieldsAt(element, {
      name: '',
      path: `${place.path}[${index}]`,
    });
  });

  const rest = Array.flatMap(ast.rest, (element) => {
    return fieldsAt(element, {
      name: '',
      path: `${place.path}[]`,
    });
  });

  return [...elements, ...rest];
};

/**
 * A literal as a field: a number the one value it takes, any other literal no number.
 */
const literalField = (ast: SchemaAST.Literal, place: Place): readonly WireField[] => {
  if (!Predicate.isNumber(ast.literal)) {
    return [];
  }

  const end = endAt(ast.literal, false);

  return [
    {
      isWhole: Number.isInteger(ast.literal),
      kind: 'number',
      path: place.path,
      range: Option.some({
        highest: end,
        lowest: end,
      }),
    },
  ];
};

/**
 * A number as a field, with the range its checks bound it within and whether they take whole numbers alone, and each of
 * its checks the check cannot read.
 */
const numberField = (ast: SchemaAST.Number, place: Place): readonly WireField[] => {
  const { isWhole, range, unread } = checksRead(ast.checks ?? []);

  return [
    {
      isWhole,
      kind: 'number',
      path: place.path,
      range,
    },
    ...Array.flatMap(unread, (what) => {
      return unreadableAt(place, what);
    }),
  ];
};

/**
 * A text as a field.
 */
const textField = (place: Place): readonly WireField[] => {
  return [
    {
      kind: 'text',
      path: place.path,
    },
  ];
};

/**
 * The fields of a union: its names as one set of names, and every other member's fields (a number literal the one
 * value it takes).
 */
const unionFields = (ast: SchemaAST.Union, place: Place, fieldsAt: Walk): readonly WireField[] => {
  const [names, others] = Array.partition(ast.types, (member) => {
    if (SchemaAST.isLiteral(member) && Predicate.isString(member.literal)) {
      return Result.succeed(member.literal);
    }

    return Result.fail(member);
  });

  const named: readonly WireField[] = Array.isReadonlyArrayNonEmpty(names)
    ? [
        {
          kind: 'literals',
          literals: names,
          path: place.path,
        },
      ]
    : [];

  return [
    ...named,
    ...Array.flatMap(others, (member) => {
      return fieldsAt(member, place);
    }),
  ];
};

/**
 * The fields under a node of an encoded schema, every kind of node named: those that hold no number read as none, and
 * those that could hold one the check cannot read (an opaque declaration, a lazy schema, an unknown, an enum, any
 * object) named as unreadable.
 */
const fieldsAt: Walk = (ast, place) => {
  return Match.value(ast).pipe(
    Match.tag('Arrays', (arrays) => {
      return arrayFields(arrays, place, fieldsAt);
    }),
    Match.tag('Literal', (literal) => {
      return literalField(literal, place);
    }),
    Match.tag('Number', (number) => {
      return numberField(number, place);
    }),
    Match.tag('Objects', (objects) => {
      return objectFields(objects, place, fieldsAt);
    }),
    Match.tag('String', () => {
      return textField(place);
    }),
    Match.tag('Union', (union) => {
      return unionFields(union, place, fieldsAt);
    }),
    Match.tag('Any', 'Declaration', 'Enum', 'ObjectKeyword', 'Suspend', 'Unknown', (node) => {
      return unreadableAt(place, node._tag);
    }),
    Match.tag('BigInt', 'Boolean', 'Never', 'Null', 'Symbol', 'TemplateLiteral', 'Undefined', 'UniqueSymbol', 'Void', Function.constant(NO_FIELDS)),
    Match.exhaustive,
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
          text: () => {
            return Option.none();
          },
          unreadable: () => {
            return Option.none();
          },
        }),
        Match.exhaustive,
      );
    }),
  );
};

/**
 * The nodes among the fields that could hold a number the check cannot read, by their paths and what they are.
 */
export const wireUnreadable = (fields: readonly WireField[]) => {
  return Array.filter(fields, (field) => {
    return field.kind === 'unreadable';
  });
};

/**
 * Whether the field at a path takes a text of no set of names.
 */
export const isWireText = (fields: readonly WireField[], path: string) => {
  return Array.some(fields, (field) => {
    return field.kind === 'text' && field.path === path;
  });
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
        text: Function.constant([]),
        unreadable: Function.constant([]),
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
