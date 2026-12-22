import { STAGE_FUNCTIONS, type StageFunctionReference } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Number, Option, Predicate, Schema, SchemaAST, String } from 'effect';

/**
 * A field of the client that takes a number: its name in a request, and whether its schema takes a number.
 */
export interface NumberField {
  readonly takes: Predicate.Predicate<number>;
  readonly wireName: string;
}

/**
 * The fields of an object of a schema with their names, none for a colour, whose channels its cell says in words.
 */
const heldIn = (ast: SchemaAST.Objects) => {
  const named = Array.map(ast.propertySignatures, ({ name, type }) => {
    return Option.map(Option.liftPredicate(name, Predicate.isString), (key) => {
      return {
        key,
        type,
      };
    });
  });

  const held = Array.getSomes(named);

  const isColour = Array.some(held, ({ key }) => {
    return key === 'green';
  });

  if (isColour) {
    return [];
  }

  return held;
};

/**
 * The fields below a node of a schema that take a number, found by walking the schema itself, so what they take is
 * asked of their checks and of no document made from them.
 */
const fieldsIn = (ast: SchemaAST.AST, name: string): readonly NumberField[] => {
  if (SchemaAST.isArrays(ast)) {
    return Array.flatMap(ast.rest, (element) => {
      return fieldsIn(element, name);
    });
  }

  if (SchemaAST.isObjects(ast)) {
    return Array.flatMap(heldIn(ast), ({ key, type }) => {
      return fieldsIn(type, key);
    });
  }

  if (!SchemaAST.isNumber(ast)) {
    return [];
  }

  return [
    {
      takes: Schema.is(Schema.make<Schema.Schema<unknown>>(ast)),
      wireName: String.capitalize(name),
    },
  ];
};

/**
 * Every field of a function's command and answer that takes a number.
 */
const numberFieldsOf = ({ answers, takes }: StageFunctionReference) => {
  return Array.flatMap([...Option.toArray(takes), ...Option.toArray(answers)], ({ client }) => {
    return fieldsIn(SchemaAST.toType(client.ast), '');
  });
};

/**
 * Every function of the stage with the fields of its command and its answer that take a number.
 */
export const NUMBER_FIELDS = Array.map(STAGE_FUNCTIONS, (stageFunction) => {
  return {
    fields: numberFieldsOf(stageFunction),
    name: stageFunction.name,
  };
});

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
  const matched = String.match(cell, /^(?<whole>whole number, )?(?:any number|(?<lowest>-?[\d.]+) (?:or more|to (?<highest>-?[\d.]+)))$/u);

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
 * where an end is open, and a half where it takes more than whole numbers.
 */
export const isExactly = ({ takes }: NumberField, { highest, isWhole, lowest }: PrintedRange) => {
  const low = Option.getOrElse(lowest, Function.constant(-FAR));
  const high = Option.getOrElse(highest, Function.constant(FAR));
  const past = isWhole ? 1 : 0.001;
  const takesPast = [...(Option.isSome(lowest) ? [low - past] : []), ...(Option.isSome(highest) ? [high + past] : [])];

  if (Array.some(takesPast, takes) || takes(low + 0.5) === isWhole) {
    return false;
  }

  return Array.every([low, high], takes);
};
