import { codeTexts, commandLineProblems } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { alternatives, itemsOf, type Keywords, keywordsOf, propertiesOf, recordValueOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Option, pipe, Record, String } from 'effect';

import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * A key path of the configuration as a code span writes it: words joined by dots, each word optionally followed by
 * `[]` or an index (`lanes.prod.approval`, `lanes.<lane>.after`, `targets[].distTags`, `targets[0].lanes`).
 */
const KEY_PATH = /^[A-Za-z<>-]+(?:\[\d*\])?(?:\.[A-Za-z<>-]+(?:\[\d*\])?)*$/u;

/**
 * A key path that goes below its first key: it holds a dot or brackets.
 */
const NESTED = /[.[]/u;

/**
 * A key the prose names as one: "the `prerelease` key".
 */
const NAMED_KEY = /`(?<key>[^`\n]+)` key\b/gu;

/**
 * One step of a key path: the key, and whether it steps into an array's elements after it.
 */
interface KeyStep {
  readonly elements: boolean;
  readonly key: string;
}

/**
 * The steps of a key path.
 */
const keySteps = (path: string): readonly KeyStep[] => {
  return Array.map(String.split(path, '.'), (segment) => {
    return {
      elements: pipe(segment, String.includes('[')),
      key: pipe(segment, String.replace(/\[\d*\]$/u, '')),
    };
  });
};

/**
 * The JSON Schemas a key of any of the given objects holds: its property, or a record's value for any key.
 */
const stepInto = (nodes: readonly Keywords[], step: KeyStep): readonly Keywords[] => {
  const values = pipe(
    nodes,
    Array.flatMap(alternatives),
    Array.flatMap((node) => {
      const value = pipe(
        Record.get(propertiesOf(node), step.key),
        Option.orElse(() => {
          return recordValueOf(node);
        }),
      );

      return Option.toArray(value);
    }),
  );

  if (!step.elements) {
    return values;
  }

  return pipe(
    values,
    Array.flatMap(alternatives),
    Array.flatMap((node) => {
      return Option.toArray(itemsOf(node));
    }),
  );
};

/**
 * Whether a key path names a key the configuration has.
 */
const hasKeyPath = (configuration: Keywords, path: string) => {
  return Array.isReadonlyArrayNonEmpty(Array.reduce(keySteps(path), [configuration], stepInto));
};

/**
 * Every key name anywhere in a JSON Schema.
 */
const keyNames = (node: Keywords): readonly string[] => {
  const nodes = Array.flatMap([node, ...Option.toArray(recordValueOf(node)), ...Option.toArray(itemsOf(node))], alternatives);

  return Array.flatMap(nodes, (each) => {
    return Array.flatMap(Record.toEntries(propertiesOf(each)), ([name, child]) => {
      return [name, ...keyNames(child)];
    });
  });
};

/**
 * Whether a code span is a key path that starts at a top-level key of the configuration, rather than other code
 * (`release.config.ts`, `@acme/widgets@1.4.0`).
 */
const isConfigPath = (configuration: Keywords, code: string) => {
  if (!KEY_PATH.test(code) || !NESTED.test(code)) {
    return false;
  }

  const root = pipe(code, String.split('.'), Array.headNonEmpty, String.replace(/\[\d*\]$/u, ''));

  return Record.has(propertiesOf(configuration), root);
};

/**
 * The keys a page names as keys ("the `prerelease` key").
 */
const namedKeys = (text: string) => {
  return pipe(
    text,
    String.matchAll(NAMED_KEY),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.key));
    }),
  );
};

/**
 * What is wrong with the configuration keys a page names: each key path from a top-level key that leads nowhere, and
 * each key it calls one that the configuration does not have anywhere.
 */
const keyProblems = (reference: ReleaseKitReference, text: string): readonly string[] => {
  const configuration = keywordsOf(reference.configuration);
  const names = keyNames(configuration);

  const paths = Array.filter(codeTexts(text), (code) => {
    return isConfigPath(configuration, code) && !hasKeyPath(configuration, code);
  });

  const named = Array.filter(namedKeys(text), (key) => {
    return !Array.contains(names, key) && !isConfigPath(configuration, key);
  });

  return Array.map(Array.dedupe([...paths, ...named]), (key) => {
    return `no configuration key ${key}`;
  });
};

/**
 * Every name a page of the docs gives that release-kit's code does not have: a command or flag of a `release-kit`
 * command line, or a key of `release.config.ts`. A page that names only what exists has none.
 */
export const unknownDocsNames = (reference: ReleaseKitReference, text: string): readonly string[] => {
  return [
    ...Array.flatMap(codeTexts(text), (code) => {
      return commandLineProblems('release-kit', reference, code);
    }),
    ...keyProblems(reference, text),
  ];
};
