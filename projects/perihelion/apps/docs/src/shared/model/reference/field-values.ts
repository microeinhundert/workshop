import { inlineCode } from '@microeinhundert/docs/generators';
import type { StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Match, Option, pipe, String } from 'effect';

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
 * A number's range in words: both ends, the one it has, or any number.
 */
const rangeText = (lowest: Option.Option<number>, highest: Option.Option<number>) => {
  return Option.match(lowest, {
    onNone: Function.constant('any number'),
    onSome: (low) => {
      return Option.match(highest, {
        onNone: Function.constant(`${low} or more`),
        onSome: (high) => {
          return `${low} to ${high}`;
        },
      });
    },
  });
};

/**
 * What a set of words takes: a link to the table of its values where there is one, the words themselves otherwise.
 */
const wordsText = (words: readonly string[], wireName: string) => {
  if (Option.isSome(valuesTable(words))) {
    return `[a value of ${inlineCode(wireName)}](#values-of-${String.toLowerCase(wireName)})`;
  }

  return listed(Array.map(words, inlineCode), 'or');
};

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
  return Match.value(value).pipe(
    Match.discriminators('kind')({
      group: ({ fields }) => {
        return Option.some({
          fields,
          suffix: '',
        });
      },
      list: ({ element }) => {
        return Option.map(heldFields(element), ({ fields }) => {
          return {
            fields,
            suffix: '[]',
          };
        });
      },
    }),
    Match.orElse(Option.none<HeldFields>),
  );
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
 * What the field of the given name takes, as its cell says it: a group by the section it has below, any other value by
 * its range, its words or its elements.
 */
export const takesText = (value: StageValue, wireName: string): string => {
  return Match.value(value).pipe(
    Match.discriminators('kind')({
      colour: Function.constant('a colour, each of `R`, `G` and `B` 0 to 1'),
      group: Function.constant('fields of its own, below'),
      list: ({ element, most }) => {
        const isGroup = Option.isSome(heldFields(element));

        return listText(most, isGroup ? inlineCode(`${wireName}[]`) : takesText(element, wireName));
      },
      number: ({ highest, isWhole, lowest }) => {
        const range = rangeText(lowest, highest);

        if (isWhole) {
          return `whole number, ${range}`;
        }

        return range;
      },
      switch: Function.constant('`true` or `false`'),
      text: Function.constant('text'),
      words: ({ words }) => {
        return wordsText(words, wireName);
      },
    }),
    Match.exhaustive,
  );
};

/**
 * The table of a set of words, with the name of the field that takes one of them.
 */
interface NamedValues {
  readonly name: string;
  readonly values: string;
}

/**
 * The table of the words a value takes, none for one that takes no words or whose words say all there is to say.
 */
const tableOf = (value: StageValue): Option.Option<string> => {
  if (value.kind !== 'words') {
    return Option.none();
  }

  return valuesTable(value.words);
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
