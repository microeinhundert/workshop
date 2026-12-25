import { Array, Data, Function, Option, type Schema, String } from 'effect';

/**
 * An end of a number's range: its number, and whether the range takes that number itself.
 */
export interface RangeEnd {
  readonly isIncluded: boolean;
  readonly value: number;
}

/**
 * A word a field takes, as the client writes it (`in-crowd`) and as a request does (`InCrowd`).
 */
export interface StageWord {
  readonly name: string;
  readonly wireName: string;
}

/**
 * What a field takes: a colour, by its channels alone or also by the preset it follows; a group of fields; a list of
 * values, at most so many where it is bounded; a number with the ends of its range, each none where it is open, and the
 * steps it goes in, none where it takes any number between them; a yes or no; a text, with the pattern it matches where
 * it has one; or one of a few words.
 */
export type StageValue = Data.TaggedEnum<{
  readonly Colour: {
    readonly mayFollowPreset: boolean;
  };
  readonly Group: {
    readonly fields: readonly StageField[];
  };
  readonly List: {
    readonly element: StageValue;
    readonly most: Option.Option<number>;
  };
  readonly Number: {
    readonly highest: Option.Option<RangeEnd>;
    readonly isWhole: boolean;
    readonly lowest: Option.Option<RangeEnd>;
    readonly step: Option.Option<number>;
  };
  readonly Switch: { readonly [Key in never]: never };
  readonly Text: {
    readonly pattern: Option.Option<string>;
  };
  readonly Words: {
    readonly words: readonly StageWord[];
  };
}>;

/**
 * The constructors of what a field takes.
 */
export const StageValue = Data.taggedEnum<StageValue>();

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
 * The fields a group holds, or each group in a list, with what a path writes for the list (`[]`).
 */
interface HeldFields {
  readonly fields: readonly StageField[];
  readonly suffix: string;
}

/**
 * The fields a value holds, none for one that is no group and no list of groups.
 */
export const heldFields = (value: StageValue): Option.Option<HeldFields> => {
  const holdsNone = Function.constant(Option.none<HeldFields>());

  return StageValue.$match(value, {
    Colour: holdsNone,
    Group: ({ fields }) => {
      return Option.some({
        fields,
        suffix: '',
      });
    },
    List: ({ element }) => {
      return Option.map(heldFields(element), ({ fields, suffix }) => {
        return {
          fields,
          suffix: String.concat(suffix, '[]'),
        };
      });
    },
    Number: holdsNone,
    Switch: holdsNone,
    Text: holdsNone,
    Words: holdsNone,
  });
};

/**
 * The words a value may be, those of a list's elements included, none for one that takes no words.
 */
export const wordsOf = (value: StageValue): readonly StageWord[] => {
  const hasNone = Function.constant(Array.empty<StageWord>());

  return StageValue.$match(value, {
    Colour: hasNone,
    Group: hasNone,
    List: ({ element }) => {
      return wordsOf(element);
    },
    Number: hasNone,
    Switch: hasNone,
    Text: hasNone,
    Words: ({ words }) => {
      return words;
    },
  });
};

/**
 * Every field at a path and below it, each before the ones it holds.
 */
export const placedFields = (fields: readonly StageField[], path: string): readonly PlacedField[] => {
  return Array.flatMap(fields, (field) => {
    const own = `${path}.${field.wireName}`;

    const below = Option.match(heldFields(field.value), {
      onNone: Function.constant([]),
      onSome: (held) => {
        return placedFields(held.fields, String.concat(own, held.suffix));
      },
    });

    return [
      {
        field,
        path: own,
      },
      ...below,
    ];
  });
};
