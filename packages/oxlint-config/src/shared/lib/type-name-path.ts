import { Array, Function, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { declarationPaths } from './module-imports.ts';
import { isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';

/**
 * Global objects whose members are the global types themselves (`globalThis.Record` is `Record`).
 */
const GLOBAL_OWNERS = HashSet.make('globalThis', 'self', 'window');

/**
 * Package whose exports a type name path is rooted at, as its first segment.
 */
const EFFECT_ROOT = 'effect';

/**
 * Path an identifier of a type name stands for: a global by its name when no declaration of the file binds it, or an `effect`
 * export below the package root when it is an import binding of `effect`, type-only imports included
 * (`import type { Record } from 'effect'` → `['effect', 'Record']`); none for any other declaration.
 */
const identifierPath = (sourceCode: SourceCode, identifier: ESTree.IdentifierReference): Option.Option<readonly string[]> => {
  const definition = Option.flatMap(resolveVariable(sourceCode, identifier), (variable) => {
    return Array.head(variable.defs);
  });

  return Option.match(definition, {
    onNone: () => {
      return Option.some([identifier.name]);
    },
    onSome: ({ parent }) => {
      return pipe(
        Option.fromNullishOr(parent),
        Option.filter(isNodeOfType('ImportDeclaration')),
        Option.flatMap((declaration) => {
          return Array.findFirst(declarationPaths(declaration, EFFECT_ROOT), ([local]) => {
            return local === identifier.name;
          });
        }),
        Option.map(([, path]) => {
          return Array.prepend(path, EFFECT_ROOT);
        }),
      );
    },
  });
};

/**
 * Path the owner of a qualified name leads its members to: none for a global object, whose members are globals.
 */
const ownerPath = (path: readonly string[]): readonly string[] => {
  return Array.match(path, {
    onEmpty: Function.constant(path),
    onNonEmpty: ([name, ...rest]) => {
      if (Array.isReadonlyArrayEmpty(rest) && HashSet.has(GLOBAL_OWNERS, name)) {
        return [];
      }

      return path;
    },
  });
};

/**
 * Path a type name stands for, resolved through its imports and global owners: `Record` → `['Record']`,
 * `globalThis.Record` → `['Record']`, `Record.ReadonlyRecord` with `Record` imported from `effect` →
 * `['effect', 'Record', 'ReadonlyRecord']`; none for a locally declared or another package's type, or `this`.
 */
export const typeNamePath = (sourceCode: SourceCode, typeName: ESTree.TSTypeName): Option.Option<readonly string[]> => {
  return Match.value(typeName).pipe(
    Match.withReturnType<Option.Option<readonly string[]>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifierPath(sourceCode, identifier);
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return Option.map(typeNamePath(sourceCode, left), (owner) => {
        return Array.append(ownerPath(owner), right.name);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
