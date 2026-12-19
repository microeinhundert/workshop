import { builtinModules } from 'node:module';
import { relative, sep } from 'node:path';

import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type Manifest, packageManifest } from '../../shared/lib/package-manifest.ts';
import { packageRoot } from '../../shared/lib/package-root.ts';

/**
 * The package a module specifier starts with: a scoped name (`@microeinhundert/atlas-ui`) or the first segment
 * (`effect`).
 */
const PACKAGE_NAME = /^(?:@[^/]+\/[^/]+|[^./#@][^/]*)/u;

/**
 * The package a module specifier names: `effect` for `effect/Effect`, `@microeinhundert/atlas-ui` for
 * `@microeinhundert/atlas-ui/shared/ui/modal.ts`. None for what is no package: a relative path, a `#` subpath import of
 * the package itself, a Node.js builtin and a virtual module with a scheme (`node:fs`, `virtual:assets`,
 * `cloudflare:workers`).
 */
const packageOf = (specifier: string): Option.Option<string> => {
  return pipe(
    specifier,
    String.match(PACKAGE_NAME),
    Option.flatMap(Array.head),
    Option.filter((name) => {
      return !pipe(name, String.includes(':')) && !Array.contains(builtinModules, name);
    }),
  );
};

/**
 * Whether a file sits in the `src/` of its package.
 */
const isSource = (root: string, filename: string): boolean => {
  return pipe(relative(root, filename), String.startsWith(`src${sep}`));
};

/**
 * The package a module specifier names when it is the package's own name, which loads the package's entry from a module
 * of the package itself.
 */
const ownPackage = (manifest: Manifest, specifier: string): Option.Option<string> => {
  return Option.filter(packageOf(specifier), (name) => {
    return name === manifest.name;
  });
};

/**
 * Whether a package is the manifest's own or one of its `dependencies`.
 */
const isListed = (manifest: Manifest, name: string): boolean => {
  return name === manifest.name || Array.contains(manifest.dependencies, name);
};

/**
 * The package a module specifier names when the manifest does not list it in `dependencies`: a package that imports
 * itself by its name is reported as such, not as undeclared. A package whose `files` publish only its build
 * (`"files": ["dist"]`) bundles what its source imports, so its source runs only in the workspace, where the
 * `devDependencies` are installed.
 */
const undeclaredPackage = (manifest: Manifest, specifier: string): Option.Option<string> => {
  return Option.filter(packageOf(specifier), (name) => {
    return manifest.shipsSource && !isListed(manifest, name);
  });
};

/**
 * What a module specifier gets reported for: its own package's name, or a package the manifest does not list.
 */
const findingOf = (manifest: Manifest, specifier: string) => {
  return pipe(
    ownPackage(manifest, specifier),
    Option.map((name) => {
      return {
        messageId: 'ownPackage',
        name,
      };
    }),
    Option.orElse(() => {
      return Option.map(undeclaredPackage(manifest, specifier), (name) => {
        return {
          messageId: 'undeclared',
          name,
        };
      });
    }),
  );
};

/**
 * The manifest of the package whose `src/` holds a file; none for any other file.
 */
const sourceManifest = (filename: string): Option.Option<Manifest> => {
  return pipe(
    Option.filter(packageRoot(filename), (root) => {
      return isSource(root, filename);
    }),
    Option.flatMap(packageManifest),
  );
};

/**
 * Whether an import is written `import type { A }`.
 */
const isTypeImport: Predicate.Predicate<ESTree.ImportDeclaration> = ({ importKind }) => {
  return importKind === 'type';
};

/**
 * Whether an import names at least one specifier and every one of them is marked `type`.
 */
const bindsOnlyTypeSpecifiers: Predicate.Predicate<ESTree.ImportDeclaration> = ({ specifiers }) => {
  return (
    Array.isReadonlyArrayNonEmpty(specifiers) &&
    Array.every(specifiers, (specifier) => {
      return specifier.type === 'ImportSpecifier' && specifier.importKind === 'type';
    })
  );
};

/**
 * Whether an import binds nothing but types, which TypeScript erases: `import type { A }` and `import { type A }`.
 */
const isTypeOnly: Predicate.Predicate<ESTree.ImportDeclaration> = pipe(isTypeImport, Predicate.or(bindsOnlyTypeSpecifiers));

/**
 * The visitors of every module reference a package can be named in at runtime: an import, a re-export and a dynamic
 * import of a literal.
 */
const importVisitors = (check: (source: ESTree.Node, specifier: string) => void) => {
  return {
    ExportAllDeclaration: (node: ESTree.ExportAllDeclaration) => {
      if (node.exportKind !== 'type') {
        check(node.source, node.source.value);
      }
    },
    ExportNamedDeclaration: (node: ESTree.ExportNamedDeclaration) => {
      if (Predicate.isNotNull(node.source) && node.exportKind !== 'type') {
        check(node.source, node.source.value);
      }
    },
    ImportDeclaration: (node: ESTree.ImportDeclaration) => {
      if (!isTypeOnly(node)) {
        check(node.source, node.source.value);
      }
    },
    ImportExpression: (node: ESTree.ImportExpression) => {
      if (node.source.type === 'Literal' && Predicate.isString(node.source.value)) {
        check(node.source, node.source.value);
      }
    },
  };
};

/**
 * Requires every package that a module of a package's `src/` imports at runtime to be a `dependency` of that package.
 * The `devDependencies` are not installed where the source runs or where it is vendored (`sites-checkout` keeps only
 * the runtime dependencies of a package), so a source import of one fails there. Tests, scripts, tooling and
 * configuration files may import `devDependencies`, and so may the source of a package that publishes only its bundled
 * build. A module of `src/` never imports its own package by its name, whatever the package publishes.
 */
export const declaredDependencies = defineRule({
  create: (context) => {
    const manifest = sourceManifest(context.filename);

    /**
     * Reports a module specifier that names the package itself or a package the manifest does not list.
     */
    const check = (source: ESTree.Node, specifier: string): void => {
      const finding = Option.flatMap(manifest, (found) => {
        return findingOf(found, specifier);
      });

      if (Option.isNone(finding)) {
        return;
      }

      context.report({
        data: {
          name: finding.value.name,
        },
        messageId: finding.value.messageId,
        node: source,
      });
    };

    return importVisitors(check);
  },
  meta: {
    docs: {
      description: 'Require every package imported from a package src/ to be listed in its package.json dependencies, not only its devDependencies.',
    },
    messages: {
      ownPackage: 'A module of `{{name}}` imports its own package by its name, which loads the package entry circularly. Import the module by its `#src/…` alias or a relative path.',
      undeclared: '`{{name}}` is imported from `src/` but is not in the `dependencies` of this package. Move it there from `devDependencies` (or add it): `src/` runs and is vendored with runtime dependencies only.',
    },
    type: 'problem',
  },
});
