import { frontMatter, type GeneratedPage, inlineCode, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { keywordsOf, propertiesOf, typeText, valueText } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Function, Option, pipe, Record, Schema } from 'effect';

import type { ReferenceCheck, WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * Reads a constructor's defaults as options by name; none for defaults that are no object.
 */
const decodeDefaults = Schema.decodeUnknownOption(Schema.JsonObject);

/**
 * The value an entry that leaves the given option out gets, as inline code; empty for an option without a default.
 */
const defaultText = (check: ReferenceCheck, option: string) => {
  return pipe(
    Option.fromNullOr(check.defaults),
    Option.flatMap(decodeDefaults),
    Option.flatMap((defaults) => {
      return Record.get(defaults, option);
    }),
    Option.match({
      onNone: Function.constant(''),
      onSome: (value) => {
        return inlineCode(valueText(value));
      },
    }),
  );
};

/**
 * One constructor's section: its name as the heading, then the table of its options with their types, defaults and
 * descriptions, an object's keys each in a row of its own after it (`skillsLock.file`), or the sentence that it takes
 * none.
 */
const checkSection = (check: ReferenceCheck) => {
  const options = Record.toEntries(propertiesOf(keywordsOf(check.options)));
  const heading = `## ${inlineCode(check.name)}`;

  if (Array.isReadonlyArrayEmpty(options)) {
    return `${heading}\n\nTakes no options: its entry leaves ${inlineCode('options')} out or writes ${inlineCode('{}')}.`;
  }

  const rows = Array.flatMap(options, ([name, child]) => {
    const nested = Array.map(Record.toEntries(propertiesOf(child)), ([key, grandchild]) => {
      return [inlineCode(`${name}.${key}`), tableCell(inlineCode(typeText(grandchild))), tableCell(''), tableCell(grandchild.description ?? '')];
    });

    return [[inlineCode(name), tableCell(inlineCode(typeText(child))), tableCell(defaultText(check, name)), tableCell(child.description ?? '')], ...nested];
  });

  return `${heading}\n\n${table(['Option', 'Type', 'Default', 'Description'], rows)}`;
};

/**
 * The built-in Checks reference: every constructor an entry's `use` may name, with the options it takes, generated from
 * the Schema each constructor decodes its options with.
 */
export const checksPage = Effect.fn('checksPage')(function* (reference: WorkspaceChecksReference) {
  const header = yield* frontMatter('Built-in Checks', "Every built-in constructor an entry's use names, with its options, generated from workspace-checks' code.");

  const intro = `Each section is a constructor that an entry names with ${inlineCode('use')}. An option an entry leaves out takes its default, and an option no section lists fails the configuration. What each Check reports is in [the built-in Checks guide](/docs/built-in-checks).`;

  const page: GeneratedPage = {
    file: 'reference/checks.mdx',
    text: pageText(header, [intro, ...Array.map(reference.checks, checkSection)]),
  };

  return page;
});
