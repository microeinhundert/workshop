import { frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { itemsOf, type Keywords, keywordsOf, propertiesOf, recordValueOf, typeText } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Function, Option, pipe, Record, String } from 'effect';

import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * One section of the configuration reference: its heading and the object whose keys its table lists.
 */
interface KeySection {
  readonly heading: string;
  readonly node: Keywords;
}

/**
 * Whether a JSON Schema is an object with keys of its own.
 */
const hasKeys = (node: Keywords) => {
  return !Record.isEmptyRecord(node.properties ?? {});
};

/**
 * What an alternative of an array's elements is, by the key only it has: an entry names a constructor with `use`, a
 * Check written in code has its `run`; none for any other.
 */
const alternativeLabel = (node: Keywords) => {
  const keys = propertiesOf(node);

  if (Record.has(keys, 'use')) {
    return Option.some('an entry');
  }

  if (Record.has(keys, 'run')) {
    return Option.some('a Check written in code');
  }

  return Option.none();
};

/**
 * The sections a key's value adds below its path, given the key's path and its JSON Schema.
 */
type SectionsOf = (path: string, node: Keywords) => readonly KeySection[];

/**
 * The sections of an object's keys at the given path: its own, then the ones each of its keys adds (`sectionsOf`).
 */
const objectSections = (sectionsOf: SectionsOf) => {
  return (path: string, heading: string, node: Keywords): readonly KeySection[] => {
    const nested = Array.flatMap(Record.toEntries(propertiesOf(node)), ([name, child]) => {
      return sectionsOf(String.isEmpty(path) ? name : `${path}.${name}`, child);
    });

    return [
      {
        heading,
        node,
      },
      ...nested,
    ];
  };
};

/**
 * The sections of an array's elements: one per alternative that is an object, its heading saying which it is where the
 * elements are of more than one kind (`checks[]`, an entry or a Check written in code).
 */
const elementSections = (path: string, node: Keywords, sectionsOf: SectionsOf): readonly KeySection[] => {
  const objects = Array.filter([node, ...Array.map(node.anyOf ?? [], keywordsOf)], hasKeys);

  return Array.flatMap(objects, (element) => {
    const label = pipe(
      alternativeLabel(element),
      Option.map((text) => {
        return `, ${text}`;
      }),
      Option.getOrElse(Function.constant('')),
    );

    return objectSections(sectionsOf)(path, `## ${inlineCode(path)}${label}`, element);
  });
};

/**
 * The sections a key's value adds below its path, none for a value without keys of its own: one for an object of its
 * own (`layout`), a record of objects, an array of objects (`names.consumptionPoints[]`, one section per alternative of
 * `checks[]`), each followed by its keys' sections.
 */
const keySections: SectionsOf = (path, node) => {
  if (hasKeys(node)) {
    return objectSections(keySections)(path, `## ${inlineCode(path)}`, node);
  }

  const record = Option.filter(recordValueOf(node), hasKeys);

  if (Option.isSome(record)) {
    const recordPath = `${path}.<name>`;

    return objectSections(keySections)(recordPath, `## ${inlineCode(recordPath)}`, record.value);
  }

  const elements = itemsOf(node);

  if (Option.isSome(elements)) {
    return elementSections(`${path}[]`, elements.value, keySections);
  }

  return Array.flatMap(node.anyOf ?? [], (alternative) => {
    return keySections(path, keywordsOf(alternative));
  });
};

/**
 * A section's text: its heading, the object's description, and a table of its keys with their types, whether a
 * configuration must write them and what they are for.
 */
const sectionText = (section: KeySection) => {
  const required = section.node.required ?? [];

  const rows = Array.map(Record.toEntries(propertiesOf(section.node)), ([name, child]) => {
    return [inlineCode(name), tableCell(inlineCode(typeText(child))), Array.contains(required, name) ? 'yes' : 'no', tableCell(child.description ?? '')];
  });

  return Array.join([section.heading, ...Option.toArray(Option.map(Option.fromUndefinedOr(section.node.description), mdxText)), table(['Key', 'Type', 'Required', 'Description'], rows)], '\n\n');
};

/**
 * The sections of the whole configuration, the top-level keys first, each key that holds keys of its own after.
 */
export const configurationSections = (configuration: WorkspaceChecksReference['configuration']) => {
  return objectSections(keySections)('', '## Top-level keys', keywordsOf(configuration));
};

/**
 * The configuration reference: every key of `workspace-checks.config.ts` with its type, whether it is required and its
 * description, generated from the JSON Schema of the Schema workspace-checks decodes the file with.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: WorkspaceChecksReference) {
  const header = yield* frontMatter('Configuration', 'Every key of workspace-checks.config.ts, generated from the Schema workspace-checks decodes it with.');

  const intro = `${inlineCode('workspace-checks.config.ts')} default-exports ${inlineCode('defineConfig({ … })')} from ${inlineCode('@microeinhundert/workspace-checks')}; ${inlineCode('workspace-checks.config.json')} holds the same object. Every command decodes it and refuses a key this page does not list. The options of each entry depend on the constructor its ${inlineCode('use')} names: see [Built-in Checks](/docs/reference/checks).`;

  const page: GeneratedPage = {
    file: 'reference/configuration.mdx',
    text: pageText(header, [intro, ...Array.map(configurationSections(reference.configuration), sectionText)]),
  };

  return page;
});
