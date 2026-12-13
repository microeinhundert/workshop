import { Array, Effect, Option, Record, type Schema, String } from 'effect';

import { frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '#src/shared/model/markdown.ts';
import { itemsOf, type Keywords, keywordsOf, propertiesOf, recordValueOf, typeText } from '#src/shared/model/schema-reference.ts';

/**
 * What differs between the kits in how a configuration's sections are named.
 */
export interface SectionNaming {
  /**
   * The heading of one alternative of an array's elements, given the array's path (`targets[]`) and the alternative.
   */
  readonly elementHeading: (path: string, element: Keywords) => string;
  /**
   * The path of a record's values, given the record's path and its name (`lanes.<lane>`).
   */
  readonly recordPath: (path: string, name: string) => string;
}

/**
 * What a kit's configuration page needs of it.
 */
export interface ConfigurationPageOptions {
  /**
   * The JSON Schema of the configuration.
   */
  readonly configuration: Schema.Json;
  /**
   * The description of the page.
   */
  readonly description: string;
  /**
   * The text before the sections: how the kit loads the file.
   */
  readonly intro: string;
  /**
   * How the kit's sections are named.
   */
  readonly naming: SectionNaming;
}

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
 * The sections a key's value adds below its path, given the key's path, its name and its JSON Schema.
 */
type SectionsOf = (path: string, name: string, node: Keywords) => readonly KeySection[];

/**
 * The sections of an object's keys at the given path: its own, then the ones each of its keys adds (`sectionsOf`).
 */
const objectSections = (sectionsOf: SectionsOf) => {
  return (path: string, heading: string, node: Keywords): readonly KeySection[] => {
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
 * The sections of an array's elements: one per alternative that is an object, headed as the naming says.
 */
const elementSections = (naming: SectionNaming, sectionsOf: SectionsOf) => {
  return (path: string, node: Keywords): readonly KeySection[] => {
    const objects = Array.filter([node, ...Array.map(node.anyOf ?? [], keywordsOf)], hasKeys);

    return Array.flatMap(objects, (element) => {
      return objectSections(sectionsOf)(path, naming.elementHeading(path, element), element);
    });
  };
};

/**
 * The sections a key's value adds below its path, none for a value without keys of its own: one for an object of its
 * own, a record of objects, an array of objects (one section per alternative, headed as the naming says) or
 * alternatives that are objects, each followed by its keys' sections.
 */
const keySectionsOf = (naming: SectionNaming): SectionsOf => {
  /**
   * The sections of the key at the given path.
   */
  const keySections: SectionsOf = (path, name, node) => {
    if (hasKeys(node)) {
      return objectSections(keySections)(path, `## ${inlineCode(path)}`, node);
    }

    const record = Option.filter(recordValueOf(node), hasKeys);

    if (Option.isSome(record)) {
      const recordPath = naming.recordPath(path, name);

      return objectSections(keySections)(recordPath, `## ${inlineCode(recordPath)}`, record.value);
    }

    const elements = itemsOf(node);

    if (Option.isSome(elements)) {
      return elementSections(naming, keySections)(`${path}[]`, elements.value);
    }

    return Array.flatMap(node.anyOf ?? [], (alternative) => {
      return keySections(path, name, keywordsOf(alternative));
    });
  };

  return keySections;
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

  return Array.join([section.heading, ...Option.fromUndefinedOr(section.node.description).pipe(Option.map(mdxText), Option.toArray), table(['Key', 'Type', 'Required', 'Description'], rows)], '\n\n');
};

/**
 * The configuration reference of a kit, generated from the JSON Schema of the Schema the kit decodes its file with:
 * every key with its type, whether it is required and its description, the top-level keys first, each key that holds
 * keys of its own after.
 */
export const configurationReferencePage = Effect.fn('configurationReferencePage')(function* (options: ConfigurationPageOptions) {
  const header = yield* frontMatter('Configuration', options.description);
  const sections = objectSections(keySectionsOf(options.naming))('', '## Top-level keys', keywordsOf(options.configuration));

  const page: GeneratedPage = {
    file: 'reference/configuration.mdx',
    text: pageText(header, [options.intro, ...Array.map(sections, sectionText)]),
  };

  return page;
});
