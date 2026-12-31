import { inlineCode } from '@microeinhundert/docs/generators';
import { heldFields, type RangeEnd, type StageField, StageValue, type StageWord, wordsOf } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Option, pipe, String } from 'effect';

import { inReadingOrder } from '#src/shared/model/reference/fields-in-order.ts';
import { valuesTable, valuesTitle } from '#src/shared/model/reference/value-meanings.ts';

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
 * What a number takes in words: whether it is whole, 0 where it
 * takes that beside its range, its range, and the steps it goes in.
 */
const numberText = ({ highest, isWhole, lowest, mayBeOff, step }: NumberValue) => {
  const whole = isWhole ? 'whole number, ' : '';
  const off = mayBeOff ? '0, or ' : '';

  const steps = Option.match(step, {
    onNone: Function.constant(''),
    onSome: (size) => {
      return `, in steps of ${size}`;
    },
  });

  return Array.join([whole, off, rangeText(lowest, highest), steps], '');
};

/**
 * The heading's anchor of the table of a set of words, as the site makes one of `Values of` and the table's title.
 */
const valuesAnchor = (title: string) => {
  const slug = pipe(title, String.toLowerCase, String.replaceAll(/[^a-z]/gu, ''));

  return String.concat('#values-of-', slug);
};

/**
 * What a set of words takes: a link to the table of its values where there is one, the words themselves otherwise.
 */
const wordsText = (words: readonly StageWord[], wireName: string) => {
  if (Option.isSome(valuesTable(words))) {
    return `[a value of ${inlineCode(wireName)}](${valuesAnchor(valuesTitle(words, wireName))})`;
  }

  const names = Array.map(words, (word) => {
    return inlineCode(word.wireName);
  });

  return listed(names, 'or');
};

/**
 * How many elements a list has.
 */
type ListBounds = Pick<
  Extract<
    StageValue,
    {
      readonly _tag: 'List';
    }
  >,
  'least' | 'most'
>;

/**
 * How many elements a list has in words, none for one of any number of them.
 */
const boundsText = ({ least, most }: ListBounds) => {
  return Option.map(most, (highest) => {
    return Option.match(least, {
      onNone: Function.constant(`at most ${highest}`),
      onSome: (lowest) => {
        if (lowest === highest) {
          return `${highest}`;
        }

        return `${lowest} to ${highest}`;
      },
    });
  });
};

/**
 * What a list takes of words, of texts or of groups, the last by the name of the section their fields have.
 */
const namedListText = (bounds: ListBounds, elements: string) => {
  return Option.match(boundsText(bounds), {
    onNone: Function.constant(`list of ${elements}`),
    onSome: (count) => {
      return `list of ${count} ${elements}`;
    },
  });
};

/**
 * What a list takes of numbers or colours, from what each of them takes.
 */
export const plainListText = (bounds: ListBounds, each: string) => {
  return Option.match(boundsText(bounds), {
    onNone: Function.constant(`list, each ${each}`),
    onSome: (count) => {
      return `list of ${count}, each ${each}`;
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
 * What a field that takes a text takes.
 */
type TextValue = Extract<
  StageValue,
  {
    readonly _tag: 'Text';
  }
>;

/**
 * Writes a count of characters with its thousands apart: `262,144`.
 */
const characterCount = new Intl.NumberFormat('en-US');

/**
 * A count of characters with its noun, in the singular for one.
 */
const characters = (count: number) => {
  return `${characterCount.format(count)} ${count === 1 ? 'character' : 'characters'}`;
};

/**
 * How many characters a text of a least and a most count has in words, one count alone where they are the same.
 */
const lengthBetween = (from: number, to: number) => {
  if (from !== to) {
    return `${characterCount.format(from)} to ${characters(to)}`;
  }

  return characters(to);
};

/**
 * How many characters a text has in words, none for one of any number of them.
 */
const lengthText = ({ least, most }: Pick<TextValue, 'least' | 'most'>) => {
  return pipe(
    Option.zipWith(least, most, lengthBetween),
    Option.orElse(() => {
      return Option.map(most, (to) => {
        return `at most ${characters(to)}`;
      });
    }),
    Option.orElse(() => {
      return Option.map(least, (from) => {
        return `at least ${characters(from)}`;
      });
    }),
  );
};

/**
 * What a text takes, from how long it may be and the pattern it has to match.
 */
const textText = ({ pattern, ...bounds }: TextValue) => {
  const length = Option.map(lengthText(bounds), (count) => {
    return ` of ${count}`;
  });

  const form = Option.map(pattern, (expression) => {
    return ` that matches ${inlineCode(expression)}`;
  });

  return Array.join(['text', ...Option.toArray(length), ...Option.toArray(form)], '');
};

/**
 * What the field of the given name takes, as its cell says it: a group by the section it has below, a channel by a
 * single value of it and the section all channels share, any other value by its range, its words or its elements.
 */
export const takesText = (value: StageValue, wireName: string): string => {
  return StageValue.$match(value, {
    Channel: ({ single }) => {
      return `[channel](#channels): ${takesText(single, wireName)}`;
    },
    Choice: Function.constant('fields of its own, below'),
    Colour: ({ mayFollowPreset }) => {
      return colourText(mayFollowPreset);
    },
    Group: Function.constant('fields of its own, below'),
    List: ({ element, ...bounds }) => {
      if (Option.isSome(heldFields(element))) {
        return namedListText(bounds, inlineCode(`${wireName}[]`));
      }

      const taken = takesText(element, wireName);

      if (StageValue.$is('Words')(element) || StageValue.$is('Text')(element)) {
        return namedListText(bounds, taken);
      }

      return plainListText(bounds, taken);
    },
    Number: numberText,
    Switch: Function.constant('`true` or `false`'),
    Text: textText,
    Words: ({ words }) => {
      return wordsText(words, wireName);
    },
  });
};

/**
 * The table of a set of words, with what it is named after.
 */
interface NamedValues {
  readonly name: string;
  readonly values: string;
}

/**
 * The table of the words a value or a list's elements take, none for
 * one that takes no words or whose words say all there is to say.
 */
const tableOf = (value: StageValue) => {
  return pipe(wordsOf(value), Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.flatMap(valuesTable));
};

/**
 * The fields of the groups a value holds, none for a channel, whose fields stand in the section all channels share.
 */
export const groupFields = (value: StageValue) => {
  return Option.filter(heldFields(value), () => {
    return !StageValue.$is('Channel')(value);
  });
};

/**
 * The table of every set of words a field or one below it takes, for the sets that have one.
 */
const namedValues = (fields: readonly StageField[]): readonly NamedValues[] => {
  return Array.flatMap(inReadingOrder(fields), ({ value, wireName }) => {
    const own = Array.map(Option.toArray(tableOf(value)), (values) => {
      return {
        name: valuesTitle(wordsOf(value), wireName),
        values,
      };
    });

    const below = Option.match(groupFields(value), {
      onNone: Function.constant([]),
      onSome: ({ fields: held }) => {
        return namedValues(held);
      },
    });

    return [...own, ...below];
  });
};

/**
 * The tables of the values the fields' words may be, as the blocks of a page; fields of one title share a table.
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
