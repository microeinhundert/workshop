import { Array, Option, Predicate, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { importedName } from './module-imports.ts';
import { isNodeOfType } from './node-types.ts';
import type { References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * A function a rule option names that is imported from another module, whose body the rule cannot read: its exported
 * name, and optionally the module specifier as written in the import (a bare name matches an import from any module).
 */
export interface ImportedName {
  readonly from?: string;
  readonly name: string;
}

/**
 * The imported names an option lists: each entry is a bare name (`'failedWith'`) or `{ name, from }`; anything else is
 * left out.
 */
export const importedNames = (list: unknown): readonly ImportedName[] => {
  if (!Array.isArray(list)) {
    return [];
  }

  return Array.flatMap(list as readonly unknown[], (entry): readonly ImportedName[] => {
    if (Predicate.isString(entry)) {
      return [{ name: entry }];
    }

    if (Predicate.hasProperty(entry, 'name') && Predicate.isString(entry.name)) {
      return [Predicate.hasProperty(entry, 'from') && Predicate.isString(entry.from) ? { from: entry.from, name: entry.name } : { name: entry.name }];
    }

    return [];
  });
};

/**
 * Whether an identifier is bound to an import of one of the named functions (under any local name, from the module the
 * entry names, or from any module where it names none).
 */
export const isImportedNamed = (references: References, node: ESTree.Node, names: readonly ImportedName[] | undefined): boolean => {
  if (names === undefined || Array.isReadonlyArrayEmpty(names)) {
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
        const source = parent !== null && isNodeOfType('ImportDeclaration')(parent) ? parent.source.value : undefined;

        return Option.exists(importedName(definition.node), (imported) => {
          return Array.some(names, (entry) => {
            return entry.name === imported && (entry.from === undefined || entry.from === source);
          });
        });
      });
    }),
  );
};
