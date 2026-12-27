import { Array, Data, Function, Option, Record, type Schema, String, Struct } from 'effect';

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
 * What a field takes: a channel, by a single value or by the fields that spread values or run a phaser; a colour, by
 * its channels alone or also by the preset it follows; a choice of forms, each a group of fields of which exactly one
 * is given; a group of fields; a list of values, at least and at most so many where it is bounded; a number with the
 * ends of its range, each none where it is open, the steps it goes in, none where it takes any number between them,
 * and whether it also takes 0, outside its range, to turn off what it sets; a yes or no; a text, with the pattern it
 * matches where it has one and its least and most characters where it is bounded; or one of a few words.
 */
export type StageValue = Data.TaggedEnum<{
  readonly Channel: {
    readonly fields: readonly StageField[];
    readonly single: StageValue;
  };
  readonly Choice: {
    readonly forms: readonly (readonly StageField[])[];
  };
  readonly Colour: {
    readonly mayFollowPreset: boolean;
  };
  readonly Group: {
    readonly fields: readonly StageField[];
  };
  readonly List: {
    readonly element: StageValue;
    readonly least: Option.Option<number>;
    readonly most: Option.Option<number>;
  };
  readonly Number: {
    readonly highest: Option.Option<RangeEnd>;
    readonly isWhole: boolean;
    readonly lowest: Option.Option<RangeEnd>;
    readonly mayBeOff: boolean;
    readonly step: Option.Option<number>;
  };
  readonly Switch: { readonly [Key in never]: never };
  readonly Text: {
    readonly least: Option.Option<number>;
    readonly most: Option.Option<number>;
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
   * Whether Remote Control takes it as an object that repeats its name, `{"Travel": {"Travel": 1}}`.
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
 * The words a value may be, those of a list's elements included, none for one that takes no words.
 */
export const wordsOf = (value: StageValue): readonly StageWord[] => {
  const hasNone = Function.constant(Array.empty<StageWord>());

  return StageValue.$match(value, {
    Channel: ({ single }) => {
      return wordsOf(single);
    },
    Choice: hasNone,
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
 * A field that several forms of a choice have, as one: with the words of all of them where it takes words, and as the
 * first form has it otherwise.
 */
const sharedField = (fields: readonly [StageField, ...StageField[]]): StageField => {
  const first = Array.headNonEmpty(fields);

  if (!StageValue.$is('Words')(first.value)) {
    return first;
  }

  const words = Array.flatMap(fields, ({ value }) => {
    return wordsOf(value);
  });

  return Struct.assign(first, {
    value: StageValue.Words({
      words: Array.dedupeWith(words, (one, other) => {
        return one.name === other.name;
      }),
    }),
  });
};

/**
 * The fields of all the forms of a choice, each once.
 */
const fieldsOfForms = (forms: readonly (readonly StageField[])[]) => {
  const byName = Array.groupBy(Array.flatten(forms), ({ wireName }) => {
    return wireName;
  });

  return Array.map(Record.values(byName), sharedField);
};

/**
 * Fields a value holds under its own path.
 */
const holds = ({ fields }: Pick<HeldFields, 'fields'>) => {
  return Option.some({
    fields,
    suffix: '',
  });
};

/**
 * The fields a value holds, none for one that is no group, no choice of groups and no list of either. A choice holds
 * the fields of all its forms, each once.
 */
export const heldFields = (value: StageValue): Option.Option<HeldFields> => {
  const holdsNone = Function.constant(Option.none<HeldFields>());

  return StageValue.$match(value, {
    Channel: holds,
    Choice: ({ forms }) => {
      return holds({
        fields: fieldsOfForms(forms),
      });
    },
    Colour: holdsNone,
    Group: holds,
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
