import { codeTexts, commandLineProblems } from '@microeinhundert/docs/generators';
import { Array, Option, pipe, Record, String } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * An entry's constructor or adapter, as `use: 'name'` or `"use": "name"`.
 */
const USE_NAME = /\buse"?:\s*['"](?<name>[a-z0-9-]+)['"]/gu;

/**
 * A preset, as `preset: 'name'` or `"preset": "name"`.
 */
const PRESET_NAME = /\bpreset"?:\s*['"](?<name>[a-z0-9-]+)['"]/gu;

/**
 * A permission preset as a configuration spreads it into a rule list: `...GIT_SAFETY`. A name in prose, such as a
 * removed one the migration guide lists, is no spread.
 */
const PERMISSION_PRESET_SPREAD = /\.\.\.(?<name>[A-Z][A-Z0-9_]*)\b/gu;

/**
 * An operation by its contract, as `harness-kit protocol schema` prints it: `contracts.tracker.capabilities`.
 */
const CONTRACT_OPERATION = /\bcontracts\.(?<contract>[a-z_]+)\.(?<operation>[a-z_]+)/gu;

/**
 * A top-level key of the configuration, as prose names it: the configuration's `hookBin` (an adapter, the
 * configuration's `forge` adapter, is a key of `adapters`).
 */
const CONFIG_KEY = /configuration's `(?<key>[A-Za-z]+)[`.](?! adapter)/gu;

/**
 * The values of a named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
  );
};

/**
 * The names a page gives that the reference does not have, each with what it names.
 */
const unknownNames = (names: readonly string[], known: readonly string[], kind: string) => {
  return Array.map(Array.difference(names, known), (name) => {
    return `no ${kind} ${name}`;
  });
};

/**
 * The names an entry's `use` may give: the built-in Policies and the kit's own adapters, as the configuration's
 * Schema lists them.
 */
const useNames = (reference: HarnessKitReference) => {
  return [
    ...Array.map(reference.policies, (policy) => {
      return policy.name;
    }),
    ...reference.adapters,
  ];
};

/**
 * The operations a page names by their contract, as `<contract>.<operation>`.
 */
const contractOperations = (text: string) => {
  return pipe(
    text,
    String.matchAll(CONTRACT_OPERATION),
    Array.fromIterable,
    Array.flatMap((match) => {
      return pipe(
        Option.fromUndefinedOr(match.groups),
        Option.map(({ contract, operation }) => {
          return `${contract}.${operation}`;
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * Every name a page of the docs gives that harness-kit's code does not have: a command or flag of a `harness-kit`
 * command line, the constructor or adapter of an entry's `use`, a formatter preset, a permission preset a rule list
 * spreads, an operation of a contract, or a top-level
 * key of the configuration. A page that names only what exists has none.
 */
export const unknownDocsNames = (reference: HarnessKitReference, text: string): readonly string[] => {
  const presets = Array.map(reference.presets.formatter, (preset) => {
    return preset.name;
  });

  const permissionPresets = Array.map(reference.presets.permissions, (preset) => {
    return preset.name;
  });

  const operations = Array.flatMap(Record.toEntries(reference.protocol.contracts), ([contract, messages]) => {
    return Array.map(Record.keys(messages), (operation) => {
      return `${contract}.${operation}`;
    });
  });

  const keys = Array.map(reference.configuration.keys, (key) => {
    return key.name;
  });

  return [
    ...Array.flatMap(codeTexts(text), (code) => {
      return commandLineProblems('harness-kit', reference, code);
    }),
    ...unknownNames(groupValues(text, USE_NAME, 'name'), useNames(reference), 'built-in Policy or adapter'),
    ...unknownNames(groupValues(text, PRESET_NAME, 'name'), presets, 'preset'),
    ...unknownNames(groupValues(text, PERMISSION_PRESET_SPREAD, 'name'), permissionPresets, 'permission preset'),
    ...unknownNames(contractOperations(text), operations, 'operation'),
    ...unknownNames(groupValues(text, CONFIG_KEY, 'key'), keys, 'configuration key'),
  ];
};
