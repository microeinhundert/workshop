import { inlineCode, mdxText, table, tableCell, valueText } from '@microeinhundert/docs/generators';
import { heldFields, type StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Equal, Function, Option, pipe, Predicate, String } from 'effect';

import { type FieldKind, kindsOf } from '#src/shared/model/reference/field-kinds.ts';
import { byTopic } from '#src/shared/model/reference/field-topics.ts';
import { groupFields, listed, takesText } from '#src/shared/model/reference/field-values.ts';
import { inReadingOrder } from '#src/shared/model/reference/fields-in-order.ts';
import { SCREEN_GENERATOR_OWNED } from '#src/shared/model/reference/screen-generator-meanings.ts';

/**
 * How the tables of a page read: whether the fields are of a command, which a request writes,
 * rather than of an answer, whether any of them repeats its name, so that one that does not says
 * so, and whether they are a layer's, whose generator has a value for some of those it leaves out.
 */
interface FieldUse {
  readonly hasGenerator: boolean;
  readonly hasRepeated: boolean;
  readonly isCommand: boolean;
}

/**
 * A group of fields a page has a section for: its names, more than one where groups hold
 * the same fields, what it is, its fields, and its kinds where it is of one of several.
 */
interface FieldSection {
  readonly description: string;
  readonly fields: readonly StageField[];
  readonly kinds: readonly FieldKind[];
  readonly names: readonly string[];
}

/**
 * What a field is, with how it is written where the fields around it repeat their names and it does not.
 */
const meaningText = (field: StageField, { hasRepeated, isCommand }: FieldUse) => {
  const isGroup = Option.isSome(groupFields(field.value));

  if (!isCommand || !hasRepeated || field.isRepeated || isGroup || StageValue.$is('Channel')(field.value)) {
    return tableCell(field.description);
  }

  return tableCell(`${field.description} Write it plain: ${inlineCode(`"${field.wireName}": …`)}.`);
};

/**
 * Whether a layer that leaves a field out has its generator's value for it.
 */
const isGeneratorOwned = ({ name }: StageField) => {
  return Array.some(SCREEN_GENERATOR_OWNED, (parameter) => {
    return parameter === name;
  });
};

/**
 * The value the stage takes for a field a request leaves out, as its cell says it.
 */
const fallbackText = (field: StageField, { hasGenerator }: FieldUse) => {
  if (hasGenerator && isGeneratorOwned(field)) {
    return '[its generator’s](#values-of-generator)';
  }

  return Option.match(field.fallback, {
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
 * What a field takes, as its cell says it.
 */
const takenText = ({ value, wireName }: StageField) => {
  return takesText(value, wireName);
};

/**
 * Fields as a table: what each takes, what the stage takes
 * without it where any of them has such a value, and what it is.
 */
export const fieldTable = (fields: readonly StageField[], use: FieldUse, takes: (field: StageField) => string = takenText) => {
  const hasFallback =
    use.isCommand &&
    Array.some(fields, ({ fallback }) => {
      return use.hasGenerator || Option.isSome(fallback);
    });

  const rows = Array.map(inReadingOrder(fields), (field) => {
    const fallback = hasFallback ? [fallbackText(field, use)] : [];

    return [inlineCode(field.wireName), takes(field), ...fallback, meaningText(field, use)];
  });

  return table(columns(use.isCommand, hasFallback), rows);
};

/**
 * A section for every group below the fields, each before the ones it holds, named by its path.
 */
const sectionsBelow = (fields: readonly StageField[], prefix: string): readonly FieldSection[] => {
  return Array.flatMap(inReadingOrder(fields), ({ description, value, wireName }) => {
    return Option.match(groupFields(value), {
      onNone: Function.constant([]),
      onSome: ({ fields: held, suffix }) => {
        const name = pipe(prefix, String.concat(wireName), String.concat(suffix));

        return [
          {
            description,
            fields: held,
            kinds: kindsOf(value),
            names: [name],
          },
          ...sectionsBelow(held, `${name}.`),
        ];
      },
    });
  });
};

/**
 * The sections with one more, joined with the first of them that holds the same fields where there is one
 * (`Effects.Flames`, `Effects.Sparks` …), whose own descriptions the tables above them give.
 */
const withSection = (sections: readonly FieldSection[], section: FieldSection): readonly FieldSection[] => {
  const alike = Array.findFirstIndex(sections, ({ fields }) => {
    return Equal.equals(fields, section.fields);
  });

  const joined = Option.flatMap(alike, (index) => {
    return Array.modify(sections, index, ({ names, ...shared }): FieldSection => {
      return {
        ...shared,
        description: '',
        names: [...names, ...section.names],
      };
    });
  });

  return Option.getOrElse(joined, () => {
    return [...sections, section];
  });
};

/**
 * A section's fields: a moving head's channels and a layer's as a table for each topic, any others as one.
 */
const sectionTables = (fields: readonly StageField[], use: FieldUse): readonly string[] => {
  const own: FieldUse = {
    ...use,
    hasGenerator: Array.some(fields, ({ name }) => {
      return name === 'generator';
    }),
  };

  return Option.match(byTopic(fields), {
    onNone: () => {
      return [fieldTable(fields, own)];
    },
    onSome: Array.flatMap(([topic, channels]) => {
      return [`#### ${topic}`, fieldTable(channels, own)];
    }),
  });
};

/**
 * The fields of a section of which each is of one of several kinds: what they
 * all take as one table, then a table for each kind with fields of its own.
 */
const kindTables = ({ fields, kinds }: FieldSection, use: FieldUse): readonly string[] => {
  const shared = Array.filter(fields, ({ wireName }) => {
    return !Array.some(kinds, (kind) => {
      return Array.some(kind.fields, (field) => {
        return field.wireName === wireName;
      });
    });
  });

  const own = Array.flatMap(kinds, (kind) => {
    if (Array.isReadonlyArrayEmpty(kind.fields)) {
      return [];
    }

    return [`#### ${inlineCode(kind.name)}`, fieldTable(kind.fields, use)];
  });

  return [fieldTable(shared, use), 'Beside them, each kind has fields of its own:', ...own];
};

/**
 * Whether a field is written as an object that repeats its name.
 */
const isRepeatedField = ({ isRepeated }: StageField) => {
  return isRepeated;
};

/**
 * The fields, those below included, that are written as an object that repeats their name, in reading order.
 */
export const repeatedFields = (fields: readonly StageField[]): readonly StageField[] => {
  return Array.flatMap(inReadingOrder(fields), (field) => {
    if (isRepeatedField(field)) {
      return [field];
    }

    return Option.match(groupFields(field.value), {
      onNone: Function.constant([]),
      onSome: ({ fields: held }) => {
        return repeatedFields(held);
      },
    });
  });
};

/**
 * How a request writes a group of fields none of which repeats its name, on a page where others do.
 */
const PLAIN_NOTE = 'Write these fields plain, without repeating their names.';

/**
 * Whether none of a group's fields repeats its name and more than one
 * of them would have to say so, being neither a group nor a channel.
 */
const isAllPlain = (fields: readonly StageField[]) => {
  const plain = Array.filter(fields, ({ isRepeated, value }) => {
    return !isRepeated && Option.isNone(heldFields(value));
  });

  return Predicate.isTupleOfAtLeast(plain, 2) && !Array.some(fields, isRepeatedField);
};

/**
 * A section as the blocks of its page: its names, what it is, and its fields.
 */
const sectionBlocks = (section: FieldSection, use: FieldUse) => {
  const { description, fields, kinds, names } = section;
  const heading = `### ${listed(Array.map(names, inlineCode), 'and')}`;
  const lead = String.isEmpty(description) ? [heading] : [heading, mdxText(description)];

  if (Array.isReadonlyArrayNonEmpty(kinds)) {
    return [...lead, ...kindTables(section, use)];
  }

  if (use.hasRepeated && isAllPlain(fields)) {
    return [
      ...lead,
      PLAIN_NOTE,
      ...sectionTables(fields, {
        ...use,
        hasRepeated: false,
      }),
    ];
  }

  return [...lead, ...sectionTables(fields, use)];
};

/**
 * The fields of a command or an answer as the blocks of its page: a
 * table of its own fields, then a section for each group they hold.
 */
export const fieldBlocks = (fields: readonly StageField[], isCommand: boolean): readonly string[] => {
  const use: FieldUse = {
    hasGenerator: false,
    hasRepeated: Array.isReadonlyArrayNonEmpty(repeatedFields(fields)),
    isCommand,
  };

  const sections = pipe(sectionsBelow(fields, ''), Array.reduce(Array.empty<FieldSection>(), withSection));

  return [
    ...sectionTables(fields, use),
    ...Array.flatMap(sections, (section) => {
      return sectionBlocks(section, use);
    }),
  ];
};
