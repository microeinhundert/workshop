import { inlineCode, mdxText, table, tableCell, valueText } from '@microeinhundert/docs/generators';
import { heldFields, type StageField } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Equal, Function, Option, pipe, String } from 'effect';

import { listed, takesText } from '#src/shared/model/reference/field-values.ts';
import { byHeadTopic, inReadingOrder } from '#src/shared/model/reference/reading-order.ts';

/**
 * How the tables of a page read: whether the fields are of a command, which a request writes, rather than of an answer,
 * and whether any of them repeats its name, so that one that does not says so.
 */
interface FieldUse {
  readonly hasRepeated: boolean;
  readonly isCommand: boolean;
}

/**
 * A group of fields a page has a section for: its names, more than one where groups hold the same fields, what it is,
 * and its fields.
 */
interface FieldSection {
  readonly description: string;
  readonly fields: readonly StageField[];
  readonly names: readonly string[];
}

/**
 * What a field is, with how it is written where the fields around it repeat their names and it does not.
 */
const meaningText = (field: StageField, { hasRepeated, isCommand }: FieldUse) => {
  const isGroup = Option.isSome(heldFields(field.value));

  if (!isCommand || !hasRepeated || field.isRepeated || isGroup) {
    return tableCell(field.description);
  }

  return tableCell(`${field.description} Write it plain: ${inlineCode(`"${field.wireName}": …`)}.`);
};

/**
 * The value the stage takes for a field a request leaves out, as its cell says it.
 */
const fallbackText = ({ fallback }: StageField) => {
  return Option.match(fallback, {
    onNone: Function.constant('nothing'),
    onSome: (value) => {
      return inlineCode(valueText(value));
    },
  });
};

/**
 * The names of a table's columns.
 */
const columns = (isCommand: boolean, hasFallback: boolean) => {
  if (!isCommand) {
    return ['Field', 'Holds', 'What it is'];
  }

  if (!hasFallback) {
    return ['Field', 'Takes', 'What it does'];
  }

  return ['Field', 'Takes', 'Without it', 'What it does'];
};

/**
 * Fields as a table: what each takes, what the stage takes without it where any of them has such a value, and what it
 * is.
 */
const fieldTable = (fields: readonly StageField[], use: FieldUse) => {
  const hasFallback =
    use.isCommand &&
    Array.some(fields, ({ fallback }) => {
      return Option.isSome(fallback);
    });

  const rows = Array.map(inReadingOrder(fields), (field) => {
    const fallback = hasFallback ? [fallbackText(field)] : [];

    return [inlineCode(field.wireName), takesText(field.value, field.wireName), ...fallback, meaningText(field, use)];
  });

  return table(columns(use.isCommand, hasFallback), rows);
};

/**
 * A section for every group below the fields, each before the ones it holds, named by its path.
 */
const sectionsBelow = (fields: readonly StageField[], prefix: string): readonly FieldSection[] => {
  return Array.flatMap(inReadingOrder(fields), ({ description, value, wireName }) => {
    return Option.match(heldFields(value), {
      onNone: Function.constant([]),
      onSome: ({ fields: held, suffix }) => {
        const name = pipe(prefix, String.concat(wireName), String.concat(suffix));

        return [
          {
            description,
            fields: held,
            names: [name],
          },
          ...sectionsBelow(held, `${name}.`),
        ];
      },
    });
  });
};

/**
 * The sections with one more, joined with the last of them where the two hold the same fields (`Effects.Flames`,
 * `Effects.Sparks` …), whose own descriptions the table above them gives.
 */
const withSection = (sections: readonly FieldSection[], section: FieldSection): readonly FieldSection[] => {
  const alike = Option.filter(Array.last(sections), ({ fields }) => {
    return Equal.equals(fields, section.fields);
  });

  return Option.match(alike, {
    onNone: () => {
      return [...sections, section];
    },
    onSome: ({ fields, names }) => {
      return [
        ...Array.dropRight(sections, 1),
        {
          description: '',
          fields,
          names: [...names, ...section.names],
        },
      ];
    },
  });
};

/**
 * A section's fields: a moving head's channels as a table for each topic, any others as one.
 */
const sectionTables = (fields: readonly StageField[], use: FieldUse): readonly string[] => {
  return Option.match(byHeadTopic(fields), {
    onNone: () => {
      return [fieldTable(fields, use)];
    },
    onSome: Array.flatMap(([topic, channels]) => {
      return [`#### ${topic}`, fieldTable(channels, use)];
    }),
  });
};

/**
 * Whether any field, or any below it, is written as an object that repeats its name.
 */
export const hasRepeatedField = (fields: readonly StageField[]): boolean => {
  return Array.some(fields, ({ isRepeated, value }) => {
    if (isRepeated) {
      return true;
    }

    return Option.exists(heldFields(value), ({ fields: held }) => {
      return hasRepeatedField(held);
    });
  });
};

/**
 * The fields of a command or an answer as the blocks of its page: a table of its own fields, then a section for each
 * group they hold.
 */
export const fieldBlocks = (fields: readonly StageField[], isCommand: boolean): readonly string[] => {
  const use: FieldUse = {
    hasRepeated: hasRepeatedField(fields),
    isCommand,
  };

  const sections = pipe(sectionsBelow(fields, ''), Array.reduce(Array.empty<FieldSection>(), withSection));

  return [
    ...sectionTables(fields, use),
    ...Array.flatMap(sections, ({ description, fields: held, names }) => {
      const heading = `### ${listed(Array.map(names, inlineCode), 'and')}`;
      const lead = String.isEmpty(description) ? [] : [mdxText(description)];

      return [heading, ...lead, ...sectionTables(held, use)];
    }),
  ];
};
