import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type Manifest, packageManifest } from '../../shared/lib/package-manifest.ts';
import { packageRoot } from '../../shared/lib/package-root.ts';
import { packageOf } from '../../shared/lib/package-specifier.ts';

/**
 * The package that types another one: `@types/mdx` for `mdx`, `@types/acme__widgets` for `@acme/widgets`.
 */
const typesPackage = (name: string): string => {
  return `@types/${pipe(name, String.replace(/^@/u, ''), String.replace('/', '__'))}`;
};

/**
 * The package a module specifier names when the manifest lists neither it nor
 * the types of it; none for the package's own name, which its tests import.
 */
const unlistedPackage = ({ listed, name: own }: Manifest, specifier: string): Option.Option<string> => {
  return Option.filter(packageOf(specifier), (name) => {
    return Array.isReadonlyArrayEmpty(Array.intersection([name, typesPackage(name)], [own, ...listed]));
  });
};

/**
 * The visitors of every module reference that can name a package, those of types alone included:
 * an import, a re-export, a dynamic import of a literal and the type `import('…')`.
 */
const specifierVisitors = (check: (source: ESTree.Node, specifier: string) => void) => {
  return {
    ExportAllDeclaration: ({ source }: ESTree.ExportAllDeclaration) => {
      check(source, source.value);
    },
    ExportNamedDeclaration: ({ source }: ESTree.ExportNamedDeclaration) => {
      if (Predicate.isNotNull(source)) {
        check(source, source.value);
      }
    },
    ImportDeclaration: ({ source }: ESTree.ImportDeclaration) => {
      check(source, source.value);
    },
    ImportExpression: ({ source }: ESTree.ImportExpression) => {
      if (source.type === 'Literal' && Predicate.isString(source.value)) {
        check(source, source.value);
      }
    },
    TSImportType: ({ source }: ESTree.TSImportType) => {
      check(source, source.value);
    },
  };
};

/**
 * Requires the manifest of a file's package to list every package the file imports, as a dependency of any kind and
 * whether the import is of types alone, in tests, tooling and configuration too. A package it does not list may still
 * resolve, to the copy npm hoisted for another workspace, until that one drops it or raises its version.
 */
export const noUnlistedPackage = defineRule({
  create: (context) => {
    const manifest = pipe(packageRoot(context.filename), Option.flatMap(packageManifest));

    return specifierVisitors((source, specifier) => {
      const unlisted = Option.flatMap(manifest, (found) => {
        return unlistedPackage(found, specifier);
      });

      if (Option.isSome(unlisted)) {
        context.report({
          data: {
            name: unlisted.value,
          },
          messageId: 'unlisted',
          node: source,
        });
      }
    });
  },
  meta: {
    docs: {
      description: 'Require every package a file imports to be listed in the package.json of its package, in tests, tooling and configuration too.',
    },
    messages: {
      unlisted: '`{{name}}` is imported here but is no dependency of this package, so it resolves only to a copy npm hoisted for another workspace. Add it to `dependencies` where `src/` runs it, else to `devDependencies`.',
    },
    type: 'problem',
  },
});
