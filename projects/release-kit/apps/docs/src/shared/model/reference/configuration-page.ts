import { frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Option, pipe, Record, String } from 'effect';

import { itemsOf, propertiesOf, recordValueOf, type SchemaNode, schemaNode, typeText } from '#src/shared/model/reference/schema-node.ts';
import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * One section of the configuration reference: its heading and the object whose keys its table lists.
 */
interface KeySection {
  readonly heading: string;
  readonly node: SchemaNode;
}

/**
 * The name a record's key goes by in a key path: the record's name without its plural `s` (`lanes` → `<lane>`).
 */
const recordKeyName = (name: string) => {
  return `<${pipe(name, String.replace(/s$/u, ''))}>`;
};

/**
 * The kind an alternative of a target names, as its `kind` literal; none for an alternative without one.
 */
const kindOf = (node: SchemaNode) => {
  return pipe(
    Record.get(propertiesOf(node), 'kind'),
    Option.flatMap((kind) => {
      return Array.head(kind.enum ?? []);
    }),
  );
};

/**
 * Whether a JSON Schema is an object with keys of its own.
 */
const hasKeys = (node: SchemaNode) => {
  return !Record.isEmptyRecord(node.properties ?? {});
};

/**
 * The sections a key's value adds below its path, given the key's path, its name and its JSON Schema.
 */
type SectionsOf = (path: string, name: string, node: SchemaNode) => readonly KeySection[];

/**
 * The sections of an object's keys at the given path: its own, then the ones each of its keys adds (`sectionsOf`).
 */
const objectSections = (sectionsOf: SectionsOf) => {
  return (path: string, heading: string, node: SchemaNode): readonly KeySection[] => {
    const nested = Array.flatMap(Record.toEntries(propertiesOf(node)), ([name, child]) => {
      return sectionsOf(String.isEmpty(path) ? name : `${path}.${name}`, name, child);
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
 * The sections of an array's elements: one per alternative that is an object, headed with its `kind` where it has one.
 */
const elementSections = (path: string, node: SchemaNode, sectionsOf: SectionsOf): readonly KeySection[] => {
  const objects = Array.filter([node, ...Array.map(node.anyOf ?? [], schemaNode)], hasKeys);

  return Array.flatMap(objects, (element) => {
    const heading = Option.match(kindOf(element), {
      onNone: Function.constant(`## ${inlineCode(path)}`),
      onSome: (kind) => {
        return `## ${inlineCode(path)} with ${inlineCode(`kind: '${globalThis.String(kind)}'`)}`;
      },
    });

    return objectSections(sectionsOf)(path, heading, element);
  });
};

/**
 * The sections a key's value adds below its path, none for a value without keys of its own: one for an object of its
 * own (`verify`), a record of objects (`lanes.<lane>`), an array of objects (`targets[]`, one section per alternative
 * with its `kind`) or alternatives that are objects (`lanes.<lane>.source.push`), each followed by its keys' sections.
 */
const keySections: SectionsOf = (path, name, node) => {
  if (hasKeys(node)) {
    return objectSections(keySections)(path, `## ${inlineCode(path)}`, node);
  }

  const record = Option.filter(recordValueOf(node), hasKeys);

  if (Option.isSome(record)) {
    const recordPath = `${path}.${recordKeyName(name)}`;

    return objectSections(keySections)(recordPath, `## ${inlineCode(recordPath)}`, record.value);
  }

  const elements = itemsOf(node);

  if (Option.isSome(elements)) {
    return elementSections(`${path}[]`, elements.value, keySections);
  }

  return Array.flatMap(node.anyOf ?? [], (alternative) => {
    return keySections(path, name, schemaNode(alternative));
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
export const configurationSections = (configuration: ReleaseKitReference['configuration']) => {
  return objectSections(keySections)('', '## Top-level keys', schemaNode(configuration));
};

/**
 * The configuration reference: every key of `release.config.ts` with its type, whether it is required and its
 * description, generated from the JSON Schema of the Schema release-kit decodes the file with.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: ReleaseKitReference) {
  const header = yield* frontMatter('Configuration', 'Every key of release.config.ts, generated from the Schema release-kit decodes it with.');

  const intro = `A Project's ${inlineCode('release.config.ts')} default-exports ${inlineCode('defineConfig({ … })')} from ${inlineCode('@microeinhundert/release-kit')}. Every command decodes it and refuses a key this page does not list, then checks the keys against each other (a lane named in ${inlineCode('after')} or a target's ${inlineCode('lanes')} must be declared, for one) and names each problem with its fix.`;

  const page: GeneratedPage = {
    file: 'reference/configuration.mdx',
    text: pageText(header, [intro, ...Array.map(configurationSections(reference.configuration), sectionText)]),
  };

  return page;
});
