import { Array, Function, Match, Option, pipe, String, Tuple } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { effectSpecifier } from './effect/effect-reexports.ts';
import { staticName } from './static-name.ts';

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
  return staticName(specifier.imported);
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
 * The local name and the path each specifier of an import declaration binds, when it imports from the package: a
 * namespace import of the package is the root (`import * as effect from 'effect'` → `[]`), a namespace import of a
 * subpath its segments (`import * as Fx from 'effect/Effect'` → `['Effect']`) and a named import the export it names
 * below them (`import { runPromise } from 'effect/Effect'` → `['Effect', 'runPromise']`, `import { Effect as Fx } from
 * 'effect'` → `['Effect']`). A default import binds no path. A kit's re-export of Effect reads as Effect itself
 * (`effectSpecifier`): `import { Array } from '@microeinhundert/<kit>/effect'` binds `['Array']` of `effect`.
 */
export const declarationPaths = (declaration: ESTree.ImportDeclaration, packageName: string): readonly (readonly [string, readonly string[]])[] => {
  return Option.match(subpathSegments(effectSpecifier(declaration.source.value), packageName), {
    onNone: Function.constant([]),
    onSome: (segments) => {
      return Array.flatMap(declaration.specifiers, (specifier) => {
        return Option.toArray(specifierPath(specifier, segments));
      });
    },
  });
};
