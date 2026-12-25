import { inlineCode } from '@microeinhundert/docs/generators';
import { heldFields, type RangeEnd, type StageField, StageValue, type StageWord, wordsOf } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Option, pipe, String } from 'effect';

import { inReadingOrder } from '#src/shared/model/reference/reading-order.ts';
import { valuesTable } from '#src/shared/model/reference/value-meanings.ts';

/**
 * Words as a sentence lists them: `a`, `a or b`, `a, b or c`.
 */
export const listed = (words: readonly string[], last: 'and' | 'or') => {
  return Array.match(words, {
    onEmpty: Function.constant(''),
    onNonEmpty: (given) => {
      const before = Array.initNonEmpty(given);

      if (Array.isReadonlyArrayEmpty(before)) {
        return Array.lastNonEmpty(given);
      }

      return `${Array.join(before, ', ')} ${last} ${Array.lastNonEmpty(given)}`;
    },
  });
};

/**
 * The lowest end of a range in words, which says whether the range takes the number itself.
 */
const lowestText = ({ isIncluded, value }: RangeEnd) => {
  if (isIncluded) {
    return `${value} or more`;
  }

  return `more than ${value}`;
};

/**
 * The highest end of a range in words, which says whether the range takes the number itself.
 */
const highestText = ({ isIncluded, value }: RangeEnd) => {
  if (isIncluded) {
    return `${value} or less`;
  }

  return `less than ${value}`;
};

/**
 * A range closed at both ends in words: `0 to 8` where it takes both, each end in its own words otherwise.
 */
const closedText = (lowest: RangeEnd, highest: RangeEnd) => {
  if (lowest.isIncluded && highest.isIncluded) {
    return `${lowest.value} to ${highest.value}`;
  }

  return `${lowestText(lowest)} and ${highestText(highest)}`;
};

/**
 * A number's range in words: both ends, the one it has, or any number.
 */
const rangeText = (lowest: Option.Option<RangeEnd>, highest: Option.Option<RangeEnd>) => {
  return Option.match(lowest, {
    onNone: () => {
      return Option.match(highest, {
        onNone: Function.constant('any number'),
        onSome: highestText,
      });
    },
    onSome: (low) => {
      return Option.match(highest, {
        onNone: () => {
          return lowestText(low);
        },
        onSome: (high) => {
          return closedText(low, high);
        },
      });
    },
  });
};

/**
 * What a field that takes a number takes.
 */
type NumberValue = Extract<
  StageValue,
  {
    readonly _tag: 'Number';
  }
>;

/**
 * What a number takes in words: whether it is whole, its range, and the steps it goes in.
 */
const numberText = ({ highest, isWhole, lowest, step }: NumberValue) => {
  const whole = isWhole ? 'whole number, ' : '';

  const steps = Option.match(step, {
    onNone: Function.constant(''),
    onSome: (size) => {
      return `, in steps of ${size}`;
    },
  });

  return pipe(whole, String.concat(rangeText(lowest, highest)), String.concat(steps));
};

/**
 * What a set of words takes: a link to the table of its values where there is one, the words themselves otherwise.
 */
const wordsText = (words: readonly StageWord[], wireName: string) => {
  if (Option.isSome(valuesTable(words))) {
    return `[a value of ${inlineCode(wireName)}](#values-of-${String.toLowerCase(wireName)})`;
  }

  const names = Array.map(words, (word) => {
    return inlineCode(word.wireName);
  });

  return listed(names, 'or');
};

/**
 * What a list takes, from the most elements it has and what each of them is.
 */
const listText = (most: Option.Option<number>, elements: string) => {
  return Option.match(most, {
    onNone: Function.constant(`list of ${elements}`),
    onSome: (count) => {
      return `list of at most ${count} ${elements}`;
    },
  });
};

/**
 * What a colour takes: its channels and, where it may follow a preset, the preset's name.
 */
const colourText = (mayFollowPreset: boolean) => {
  const channels = 'a colour: `R`, `G` and `B`, each 0 to 1 and 0 where left out';

  if (mayFollowPreset) {
    return `${channels}, or \`Preset\` alone, the name of a [colour preset](/docs/lights/presets)`;
  }

  return channels;
};

/**
 * What a text takes, from the pattern it has to match.
 */
const textText = (pattern: Option.Option<string>) => {
  return Option.match(pattern, {
    onNone: Function.constant('text'),
    onSome: (form) => {
      return `text that matches ${inlineCode(form)}`;
    },
  });
};

/**
 * What the field of the given name takes, as its cell says it: a group by the section it has below, any other value by
 * its range, its words or its elements.
 */
export const takesText = (value: StageValue, wireName: string): string => {
  return StageValue.$match(value, {
    Colour: ({ mayFollowPreset }) => {
      return colourText(mayFollowPreset);
    },
    Group: Function.constant('fields of its own, below'),
    List: ({ element, most }) => {
      const isGroup = Option.isSome(heldFields(element));

      return listText(most, isGroup ? inlineCode(`${wireName}[]`) : takesText(element, wireName));
    },
    Number: numberText,
    Switch: Function.constant('`true` or `false`'),
    Text: ({ pattern }) => {
      return textText(pattern);
    },
    Words: ({ words }) => {
      return wordsText(words, wireName);
    },
  });
};

/**
 * The table of a set of words, with the name of the field that takes one of them.
 */
interface NamedValues {
  readonly name: string;
  readonly values: string;
}

/**
 * The table of the words a value or a list's elements take, none for one that takes no words or whose words say all
 * there is to say.
 */
const tableOf = (value: StageValue) => {
  return pipe(wordsOf(value), Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.flatMap(valuesTable));
};

/**
 * The table of every set of words a field or one below it takes, for the sets that have one.
 */
const namedValues = (fields: readonly StageField[]): readonly NamedValues[] => {
  return Array.flatMap(inReadingOrder(fields), ({ value, wireName }) => {
    const own = Array.map(Option.toArray(tableOf(value)), (values) => {
      return {
        name: wireName,
        values,
      };
    });

    const below = Option.match(heldFields(value), {
      onNone: Function.constant([]),
      onSome: ({ fields: held }) => {
        return namedValues(held);
      },
    });

    return [...own, ...below];
  });
};

/**
 * The tables of the values the fields' words may be, as the blocks of a page; fields of one name share a table.
 */
export const valueBlocks = (fields: readonly StageField[]): readonly string[] => {
  return pipe(
    namedValues(fields),
    Array.dedupeWith((self, that) => {
      return self.name === that.name;
    }),
    Array.flatMap(({ name, values }) => {
      return [`### Values of ${inlineCode(name)}`, values];
    }),
  );
};
