import { Array, Effect, Option, pipe, Predicate, Schema } from 'effect';
import type { ESTree, Options } from 'vite-plus/lint/plugins';

import { importedName } from './module-imports.ts';
import { isNodeOfType } from './node-types.ts';
import type { References } from './references.ts';
import { ruleOptions } from './rule-options.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * A function a rule option names that is imported from another module, whose body the rule cannot read: its exported
 * name, and optionally the module specifier as written in the import (a bare name matches an import from any module).
 */
const ImportedNameSchema = Schema.Struct({
  from: Schema.optionalKey(Schema.String),
  name: Schema.String,
});

/**
 * A function a rule option names that is imported from another module ({@link ImportedNameSchema}).
 */
export type ImportedName = typeof ImportedNameSchema.Type;

/**
 * The entries of an option list: a bare name, or an object with a name and the module it comes from.
 */
const ImportedNameEntries = Schema.Array(Schema.Union([Schema.String, ImportedNameSchema]));

/**
 * The rule options: the lists of imported functions the rule cannot read the body of, by what the rule uses them as.
 */
const ImportedNameOptions = Schema.Struct({
  failingHandlerFactories: ImportedNameEntries.pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  loggingHandlers: ImportedNameEntries.pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * Reads the option of a rule that lists imported functions.
 */
const readOptions = ruleOptions(ImportedNameOptions);

/**
 * The imported names the option of a rule lists under a key; none where the option lists none.
 */
export const importedNames = (option: Options[number] | undefined, key: keyof typeof ImportedNameOptions.Type): readonly ImportedName[] => {
  return Array.map(readOptions(option)[key], (entry): ImportedName => {
    if (Predicate.isString(entry)) {
      return {
        name: entry,
      };
    }

    return entry;
  });
};

/**
 * Whether an entry accepts the module an import comes from: it names none, or this one.
 */
const namesModule = (entry: ImportedName, source: string | undefined): boolean => {
  return Predicate.isUndefined(entry.from) || entry.from === source;
};

/**
 * Whether an import specifier binds one of the named functions: its exported name matches an entry, and the module
 * specifier too where the entry names one.
 */
const bindsNamed = (specifier: ESTree.ImportSpecifier, source: string | undefined, names: readonly ImportedName[]): boolean => {
  return Option.exists(importedName(specifier), (imported) => {
    return Array.some(names, (entry) => {
      return entry.name === imported && namesModule(entry, source);
    });
  });
};

/**
 * Whether an identifier is bound to an import of one of the named functions (under any local name, from the module the
 * entry names, or from any module where it names none).
 */
export const isImportedNamed = (references: References, node: ESTree.Node, names: readonly ImportedName[] | undefined): boolean => {
  if (Predicate.isUndefined(names)) {
    return false;
  }

  return pipe(
    Option.liftPredicate(unwrapSyntax(node), isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists((variable) => {
      return Array.some(variable.defs, (definition) => {
        if (definition.type !== 'ImportBinding' || !isNodeOfType('ImportSpecifier')(definition.node)) {
          return false;
        }

        const { parent } = definition;
        const source = Predicate.isNotNull(parent) && isNodeOfType('ImportDeclaration')(parent) ? parent.source.value : undefined;

        return bindsNamed(definition.node, source, names);
      });
    }),
  );
};
