import { Array, Match, type Option, type Schema, String } from 'effect';

/**
 * What a field takes: a number with the ends of its range, each none where it is open; one of a few words, as the stage
 * writes them; a yes or no; a colour of four channels; a text; a list of values, at most so many where it is bounded;
 * or a group of fields.
 */
export type StageValue =
  | {
      readonly element: StageValue;
      readonly kind: 'list';
      readonly most: Option.Option<number>;
    }
  | {
      readonly fields: readonly StageField[];
      readonly kind: 'group';
    }
  | {
      readonly highest: Option.Option<number>;
      readonly isWhole: boolean;
      readonly kind: 'number';
      readonly lowest: Option.Option<number>;
    }
  | {
      readonly kind: 'colour' | 'switch' | 'text';
    }
  | {
      readonly kind: 'words';
      readonly words: readonly string[];
    };

/**
 * A field of a command or an answer.
 */
export interface StageField {
  /**
   * What it is, empty where the client's schema says nothing of it.
   */
  readonly description: string;
  /**
   * The value the stage takes where a request leaves the field out, as a request writes it.
   */
  readonly fallback: Option.Option<Schema.Json>;
  /**
   * Whether Remote Control takes it as an object that repeats its name, `{"Pan": {"Pan": 30}}`.
   */
  readonly isRepeated: boolean;
  /**
   * Its name in the client.
   */
  readonly name: string;
  readonly value: StageValue;
  /**
   * Its name in a request or an answer.
   */
  readonly wireName: string;
}

/**
 * A field at its path in a request or an answer, a list's elements by `[]` (`Command.Fixtures[].Parameters.Pan`).
 */
export interface PlacedField {
  readonly field: StageField;
  readonly path: string;
}

/**
 * The fields a value holds, with the path they lie below.
 */
interface HeldFields {
  readonly fields: readonly StageField[];
  readonly path: string;
}

/**
 * The fields a value at a path holds, none for a value that holds no field.
 */
const heldFields = (value: StageValue, path: string): HeldFields => {
  return Match.value(value).pipe(
    Match.discriminators('kind')({
      group: ({ fields }) => {
        return {
          fields,
          path,
        };
      },
      list: ({ element }) => {
        return heldFields(element, String.concat(path, '[]'));
      },
    }),
    Match.orElse(() => {
      return {
        fields: [],
        path,
      };
    }),
  );
};

/**
 * Every field at a path and below it, each before the ones it holds.
 */
export const placedFields = (fields: readonly StageField[], path: string): readonly PlacedField[] => {
  return Array.flatMap(fields, (field) => {
    const own = `${path}.${field.wireName}`;
    const held = heldFields(field.value, own);

    return [
      {
        field,
        path: own,
      },
      ...placedFields(held.fields, held.path),
    ];
  });
};
