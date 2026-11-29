import { Array, Function, Match, Option, pipe, Predicate, Record, String, Tuple } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';

/**
 * The path each local name of a module stands for in one package, by the local name: a namespace import of the package
 * is the root (`import * as effect from 'effect'` → `[]`), a namespace import of a subpath its segments
 * (`import * as Fx from 'effect/Effect'` → `['Effect']`) and a named import the export it names below them
 * (`import { runPromise } from 'effect/Effect'` → `['Effect', 'runPromise']`, `import { Effect as Fx } from 'effect'` →
 * `['Effect']`). Default imports stand for no path.
 */
export type PackageImports = Record.ReadonlyRecord<string, readonly string[]>;

/**
 * The segments below the package a module specifier names, or none when it names another package.
 */
const subpathSegments = (source: string, packageName: string): Option.Option<readonly string[]> => {
  if (source === packageName) {
    return Option.some([]);
  }

  if (!pipe(source, String.startsWith(`${packageName}/`))) {
    return Option.none();
  }

  return Option.some(pipe(source, String.slice(packageName.length + 1), String.split('/')));
};

/**
 * The name a specifier imports from its module, whether written as an identifier or a string.
 */
export const importedName = (specifier: ESTree.ImportSpecifier): Option.Option<string> => {
  return Match.value(specifier.imported).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.orElse((literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
  );
};

/**
 * The local name and the path one specifier binds, given the segments of its module; none for a default import.
 */
const specifierPath = (specifier: ESTree.ImportDeclaration['specifiers'][number], segments: readonly string[]): Option.Option<readonly [string, readonly string[]]> => {
  return Match.value(specifier).pipe(
    Match.discriminator('type')('ImportNamespaceSpecifier', (namespace) => {
      return Option.some(Tuple.make(namespace.local.name, segments));
    }),
    Match.discriminator('type')('ImportSpecifier', (named) => {
      return Option.map(importedName(named), (name) => {
        return Tuple.make(named.local.name, Array.append(segments, name));
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The local name and the path each specifier of an import declaration binds, when it imports from the package.
 */
export const declarationPaths = (declaration: ESTree.ImportDeclaration, packageName: string): readonly (readonly [string, readonly string[]])[] => {
  return Option.match(subpathSegments(declaration.source.value, packageName), {
    onNone: Function.constant([]),
    onSome: (segments) => {
      return Array.flatMap(declaration.specifiers, (specifier) => {
        return Option.toArray(specifierPath(specifier, segments));
      });
    },
  });
};

/**
 * Every name a program imports from a package, with the path it stands for.
 */
export const packageImports = (program: ESTree.Program, packageName: string): PackageImports => {
  const declarations = Array.filter(program.body, (statement): statement is ESTree.ImportDeclaration => {
    return statement.type === 'ImportDeclaration' && statement.importKind !== 'type';
  });

  return Record.fromEntries(
    Array.flatMap(declarations, (declaration) => {
      return declarationPaths(declaration, packageName);
    }),
  );
};

/**
 * The path below the package that a reference reads, joined with dots: an imported name (`Fx` of
 * `import * as Fx from 'effect/Effect'` → `Effect`), or a member chain starting from one (`Fx.runPromise` →
 * `Effect.runPromise`, `effect.Effect.runPromise` → `Effect.runPromise`); none for any other node.
 */
export const importedPath = (imports: PackageImports, node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.map(Record.get(imports, identifier.name), (segments) => {
        return Array.join(segments, '.');
      });
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.flatMap(importedPath(imports, member.object), (owner) => {
        return Option.map(memberName(member), (name) => {
          return Array.join(Array.filter([owner, name], String.isNonEmpty), '.');
        });
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
