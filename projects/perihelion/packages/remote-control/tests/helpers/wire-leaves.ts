import { Array, Option, pipe, Predicate, SchemaAST, Struct } from 'effect';

import { checksRead, endAt, lengthRead, type Range } from '#tests/helpers/wire-ranges.ts';

/**
 * A field of a command as the client writes it, by its path from the function's name, an optional
 * field's repeated name taken once (`SetFixtures.Command.Fixtures[].Parameters.Pan`): a number with
 * the range its checks give, none where it takes any finite number, whether it takes whole numbers
 * alone and whether it takes 0 beside its range, one of a set of names, any other text with how
 * many characters its checks take, or a node or a check of a number or a text the check cannot read.
 */
export type WireField =
  | {
      readonly isWhole: boolean;
      readonly kind: 'number';
      readonly mayBeOff: boolean;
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
      readonly length: Option.Option<Range>;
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
export interface Place {
  readonly name: string;
  readonly path: string;
}

/**
 * What at a place the check cannot read: a node that could hold a number, or a check of a number or a text.
 */
export const unreadableAt = (place: Place, what: string): readonly WireField[] => {
  return [
    {
      kind: 'unreadable',
      path: place.path,
      what,
    },
  ];
};

/**
 * A literal as a field: a number the one value it takes, a text
 * the one name (an effect's `Kind`), any other literal neither.
 */
export const literalField = (ast: SchemaAST.Literal, place: Place): readonly WireField[] => {
  if (Predicate.isString(ast.literal)) {
    return [
      {
        kind: 'literals',
        literals: [ast.literal],
        path: place.path,
      },
    ];
  }

  if (!Predicate.isNumber(ast.literal)) {
    return [];
  }

  const end = endAt(ast.literal, false);

  return [
    {
      isWhole: Number.isInteger(ast.literal),
      kind: 'number',
      mayBeOff: false,
      path: place.path,
      range: Option.some({
        highest: end,
        lowest: end,
      }),
    },
  ];
};

/**
 * A number as a field, with the range its checks bound it within and whether
 * they take whole numbers alone, and each of its checks the check cannot read.
 */
export const numberField = (ast: SchemaAST.Number, place: Place): readonly WireField[] => {
  const { isWhole, range, unread } = checksRead(ast.checks ?? []);

  return [
    {
      isWhole,
      kind: 'number',
      mayBeOff: false,
      path: place.path,
      range,
    },
    ...Array.flatMap(unread, (what) => {
      return unreadableAt(place, what);
    }),
  ];
};

/**
 * A text as a field, with how many characters its checks take, and each of its checks the check cannot read.
 */
export const textField = (ast: SchemaAST.String, place: Place): readonly WireField[] => {
  const { length, unread } = lengthRead(ast.checks ?? []);

  return [
    {
      kind: 'text',
      length,
      path: place.path,
    },
    ...Array.flatMap(unread, (what) => {
      return unreadableAt(place, what);
    }),
  ];
};

/**
 * Whether a member of a union is the 0 a number takes beside its range.
 */
const isOff = (member: SchemaAST.AST): member is SchemaAST.Literal => {
  return SchemaAST.isLiteral(member) && member.literal === 0;
};

/**
 * Whether a union is of 0 and a number with a range, as the client writes a number that may be off.
 */
export const mayBeOff = ({ types }: SchemaAST.Union) => {
  if (!Predicate.isTupleOf(types, 2)) {
    return false;
  }

  const [off, range] = types;

  return isOff(off) && SchemaAST.isNumber(range);
};

/**
 * The fields of a number that may be off: its range as one field, which says that it takes 0 beside it.
 */
export const offFields = (ast: SchemaAST.Union, place: Place): readonly WireField[] => {
  return pipe(
    Array.filter(ast.types, SchemaAST.isNumber),
    Array.flatMap((number) => {
      return numberField(number, place);
    }),
    Array.map((field) => {
      return Struct.assign(field, {
        mayBeOff: true,
      });
    }),
  );
};
