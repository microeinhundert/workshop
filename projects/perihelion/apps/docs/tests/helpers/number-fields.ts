import { type PlacedField, placedFields, type StageFunctionReference, type StageStruct, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Match, Number, Option, pipe, Predicate, Result, Schema, SchemaAST, String } from 'effect';

import { requireFieldsOnce } from '#tests/helpers/struct-fields.ts';

/**
 * A field of the client that takes a number: its path in a request or an answer (`.Rails[].Index`), the kind whose
 * field it is where the group that holds it is of one of several (`Twirl`), and whether its schema takes a number.
 */
export interface NumberField {
  readonly kind: Option.Option<string>;
  readonly path: string;
  readonly takes: Predicate.Predicate<number>;
}

/**
 * A node of a schema at its path in a request or an answer, with
 * the kind of the group it lies in, none where that is of no kind.
 */
interface PlacedAst {
  readonly ast: SchemaAST.AST;
  readonly kind: Option.Option<string>;
  readonly path: string;
}

/**
 * The kind an object of a schema always is, as a request writes it, none for one that is of no kind.
 */
const kindOf = ({ propertySignatures }: SchemaAST.Objects) => {
  return Array.findFirst(propertySignatures, ({ name, type }) => {
    if (name !== 'kind' || !SchemaAST.isLiteral(type)) {
      return Option.none();
    }

    return Option.some(pipe(`${type.literal}`, String.kebabToSnake, String.snakeToPascal));
  });
};

/**
 * The nodes of the fields of an object of a schema.
 */
const heldIn = (ast: SchemaAST.Objects, { kind, path }: PlacedAst) => {
  const own = kindOf(ast);

  return Array.map(ast.propertySignatures, ({ name, type }): PlacedAst => {
    return {
      ast: type,
      kind: Option.orElse(own, Function.constant(kind)),
      path: `${path}.${String.capitalize(String.String(name))}`,
    };
  });
};

/**
 * The nodes right below a node of a schema: a list's elements, an object's fields, or for a union its members, at the
 * union's own path, so a channel's single value stands at the channel's path.
 */
const nodesBelow = (placed: PlacedAst): readonly PlacedAst[] => {
  return Match.value(placed.ast).pipe(
    Match.tag('Arrays', ({ rest }) => {
      return Array.map(rest, (element): PlacedAst => {
        return {
          ast: element,
          kind: placed.kind,
          path: String.concat(placed.path, '[]'),
        };
      });
    }),
    Match.tag('Objects', (struct) => {
      return heldIn(struct, placed);
    }),
    Match.tag('Union', ({ types }) => {
      return Array.map(types, (type): PlacedAst => {
        return {
          ...placed,
          ast: type,
        };
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Whether a node takes one number alone, such as 0.
 */
const isOneNumber = (ast: SchemaAST.AST) => {
  if (!SchemaAST.isLiteral(ast)) {
    return false;
  }

  return Predicate.isNumber(ast.literal);
};

/**
 * Whether a node takes numbers and nothing else: a number, or a union of 0 and a range.
 */
const takesNumbersAlone = (ast: SchemaAST.AST): boolean => {
  if (SchemaAST.isUnion(ast)) {
    return Array.every(ast.types, takesNumbersAlone);
  }

  return SchemaAST.isNumber(ast) || isOneNumber(ast);
};

/**
 * The fields at a node of a schema and below it that take a number, found by walking
 * the schema itself, so what they take is asked of their checks and of no document made
 * from them. The walk stops at the colours, whose channels their cells say in words.
 */
const fieldsIn = (placed: PlacedAst, colours: readonly string[]): readonly NumberField[] => {
  const { ast, kind, path } = placed;

  if (Array.contains(colours, path)) {
    return [];
  }

  if (takesNumbersAlone(ast)) {
    return [
      {
        kind,
        path,
        takes: Schema.is(Schema.make<Schema.Schema<unknown>>(ast)),
      },
    ];
  }

  return Array.flatMap(nodesBelow(placed), (below) => {
    return fieldsIn(below, colours);
  });
};

/**
 * Where the colours of a field stand in a request: at its own path for a colour and a
 * channel of colour, one below for a list of them, and nowhere for any other field.
 */
const colourPaths = ({ field, path }: PlacedField): readonly string[] => {
  const isColour = StageValue.$is('Colour');

  return Match.value(field.value).pipe(
    Match.tag('Channel', ({ single }) => {
      return Array.filter([path], () => {
        return isColour(single);
      });
    }),
    Match.tag('Colour', () => {
      return [path];
    }),
    Match.tag('List', ({ element }) => {
      return Array.filter([String.concat(path, '[]')], () => {
        return isColour(element);
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The fields of a command or an answer that take a number, its colours known as the client's reader knows them.
 */
const requireStructNumbers = (struct: StageStruct) => {
  return Result.map(requireFieldsOnce(struct), (fields) => {
    const root: PlacedAst = {
      ast: SchemaAST.toType(struct.client.ast),
      kind: Option.none(),
      path: '',
    };

    return fieldsIn(root, Array.flatMap(placedFields(fields, ''), colourPaths));
  });
};

/**
 * Every field of a function's command and answer that takes a number.
 */
export const requireNumberFields = ({ answers, takes }: StageFunctionReference) => {
  const numbers = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireStructNumbers);

  return Result.map(Result.all(numbers), Array.flatten);
};

/**
 * A range a cell of the reference prints: its ends, none where it is open,
 * whether it takes whole numbers alone, and whether it takes 0 beside the range.
 */
export interface PrintedRange {
  readonly highest: Option.Option<number>;
  readonly isWhole: boolean;
  readonly lowest: Option.Option<number>;
  readonly mayBeOff: boolean;
}

/**
 * The range a cell prints in one of the forms the stage's fields have, none for a cell that prints another.
 */
export const printedRange = (cell: string): Option.Option<PrintedRange> => {
  const matched = String.match(cell, /^(?:list(?: of (?:(?:\d+ to|at most) )?\d+)?, each )?(?:\[channel\]\(#channels\): )?(?<whole>whole number, )?(?<off>0, or )?(?:any number|(?<lowest>-?[\d.]+) (?:or more|to (?<highest>-?[\d.]+)))$/u);

  return Option.map(matched, ({ groups = {} }) => {
    return {
      highest: Option.flatMap(Option.fromUndefinedOr(groups.highest), Number.parse),
      isWhole: Predicate.isNotUndefined(groups.whole),
      lowest: Option.flatMap(Option.fromUndefinedOr(groups.lowest), Number.parse),
      mayBeOff: Predicate.isNotUndefined(groups.off),
    };
  });
};

/**
 * A number far outside every range of the stage.
 */
const FAR = 1e6;

/**
 * Whether a field takes exactly the numbers a printed range says: each end and nothing right
 * past it, a number far away where an end is open, one between two whole numbers where it takes
 * more than those, and 0 below a range that starts above it only where the range says so.
 */
export const isExactly = ({ takes }: NumberField, { highest, isWhole, lowest, mayBeOff }: PrintedRange) => {
  const low = Option.getOrElse(lowest, Function.constant(-FAR));
  const high = Option.getOrElse(highest, Function.constant(FAR));
  const past = isWhole ? 1 : 0.001;
  const takesPast = [...(Option.isSome(lowest) ? [low - past] : []), ...(Option.isSome(highest) ? [high + past] : [])];

  // A range may be narrower than one: the share of the field a sparkle lights goes to 0.05.
  const between = low + Number.min(0.5, (high - low) / 2);

  if (Array.some(takesPast, takes) || takes(between) === isWhole) {
    return false;
  }

  if (low > 0 && takes(0) !== mayBeOff) {
    return false;
  }

  return Array.every([low, high], takes);
};
