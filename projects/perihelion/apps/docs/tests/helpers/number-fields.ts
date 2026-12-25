import { placedFields, requireStageFields, type StageFunctionReference, type StageStruct, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Match, Number, Option, Predicate, Result, Schema, SchemaAST, String } from 'effect';

/**
 * A field of the client that takes a number: its path in a request or an answer (`.Rails[].Index`), and whether its
 * schema takes a number.
 */
export interface NumberField {
  readonly path: string;
  readonly takes: Predicate.Predicate<number>;
}

/**
 * A node of a schema at its path in a request or an answer.
 */
interface PlacedAst {
  readonly ast: SchemaAST.AST;
  readonly path: string;
}

/**
 * The nodes of the fields of an object of a schema.
 */
const heldIn = (ast: SchemaAST.Objects, path: string) => {
  return Array.map(ast.propertySignatures, ({ name, type }): PlacedAst => {
    return {
      ast: type,
      path: `${path}.${String.capitalize(String.String(name))}`,
    };
  });
};

/**
 * The nodes right below a node of a schema: a list's elements, an object's fields, or for a union its members, at the
 * union's own path, so a channel's single value stands at the channel's path.
 */
const nodesBelow = ({ ast, path }: PlacedAst): readonly PlacedAst[] => {
  return Match.value(ast).pipe(
    Match.tag('Arrays', ({ rest }) => {
      return Array.map(rest, (element): PlacedAst => {
        return {
          ast: element,
          path: String.concat(path, '[]'),
        };
      });
    }),
    Match.tag('Objects', (struct) => {
      return heldIn(struct, path);
    }),
    Match.tag('Union', ({ types }) => {
      return Array.map(types, (type): PlacedAst => {
        return {
          ast: type,
          path,
        };
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The fields at a node of a schema and below it that take a number, found by walking the schema itself, so what they
 * take is asked of their checks and of no document made from them. The walk stops at the colours, whose channels their
 * cells say in words.
 */
const fieldsIn = (placed: PlacedAst, colours: readonly string[]): readonly NumberField[] => {
  const { ast, path } = placed;

  if (Array.contains(colours, path)) {
    return [];
  }

  if (SchemaAST.isNumber(ast)) {
    return [
      {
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
 * Whether a value is a colour, or a channel of colour.
 */
const isColour = (value: StageValue) => {
  if (StageValue.$is('Channel')(value)) {
    return StageValue.$is('Colour')(value.single);
  }

  return StageValue.$is('Colour')(value);
};

/**
 * The fields of a command or an answer that take a number, its colours known as the client's reader knows them.
 */
const requireStructNumbers = (struct: StageStruct) => {
  return Result.map(requireStageFields(struct), (fields) => {
    const colours = Array.filter(placedFields(fields, ''), ({ field }) => {
      return isColour(field.value);
    });

    const root: PlacedAst = {
      ast: SchemaAST.toType(struct.client.ast),
      path: '',
    };

    return fieldsIn(
      root,
      Array.map(colours, ({ path }) => {
        return path;
      }),
    );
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
 * A range a cell of the reference prints: its ends, none where it is open, and whether it takes whole numbers alone.
 */
export interface PrintedRange {
  readonly highest: Option.Option<number>;
  readonly isWhole: boolean;
  readonly lowest: Option.Option<number>;
}

/**
 * The range a cell prints in one of the forms the stage's fields have, none for a cell that prints another.
 */
export const printedRange = (cell: string): Option.Option<PrintedRange> => {
  const matched = String.match(cell, /^(?:list of (?:\d+ to|at most) \d+, each )?(?:\[channel\]\(#channels\): )?(?<whole>whole number, )?(?:any number|(?<lowest>-?[\d.]+) (?:or more|to (?<highest>-?[\d.]+)))$/u);

  return Option.map(matched, ({ groups = {} }) => {
    return {
      highest: Option.flatMap(Option.fromUndefinedOr(groups.highest), Number.parse),
      isWhole: Predicate.isNotUndefined(groups.whole),
      lowest: Option.flatMap(Option.fromUndefinedOr(groups.lowest), Number.parse),
    };
  });
};

/**
 * A number far outside every range of the stage.
 */
const FAR = 1e6;

/**
 * Whether a field takes exactly the numbers a printed range says: each end and nothing right past it, a number far away
 * where an end is open, and one between two whole numbers where it takes more than those.
 */
export const isExactly = ({ takes }: NumberField, { highest, isWhole, lowest }: PrintedRange) => {
  const low = Option.getOrElse(lowest, Function.constant(-FAR));
  const high = Option.getOrElse(highest, Function.constant(FAR));
  const past = isWhole ? 1 : 0.001;
  const takesPast = [...(Option.isSome(lowest) ? [low - past] : []), ...(Option.isSome(highest) ? [high + past] : [])];

  // A range may be narrower than one: the share of the field a sparkle lights goes to 0.05.
  const between = low + Number.min(0.5, (high - low) / 2);

  if (Array.some(takesPast, takes) || takes(between) === isWhole) {
    return false;
  }

  return Array.every([low, high], takes);
};
