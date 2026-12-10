import { relative } from 'node:path';

import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { packageManifest } from '../../shared/lib/package-manifest.ts';
import { packageRoot } from '../../shared/lib/package-root.ts';
import { isImportBinding } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether a node reads an import binding of the module: the barrel's `import { a } …; export { a }`.
 */
const isImportBindingNode = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return isImportBinding(sourceCode, identifier);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The expression an `export default` exports, when it exports one rather than declaring a function or a class.
 */
const defaultExpression = (declaration: ESTree.ExportDefaultDeclaration['declaration']): Option.Option<ESTree.Expression> => {
  return Match.value(declaration).pipe(
    Match.withReturnType<Option.Option<ESTree.Expression>>(),
    Match.discriminator('type')('ClassDeclaration', 'FunctionDeclaration', 'TSDeclareFunction', 'TSInterfaceDeclaration', () => {
      return Option.none();
    }),
    Match.orElse((expression) => {
      return Option.some(unwrapTypedExpression(expression));
    }),
  );
};

/**
 * Whether a file is an entry of its package: a module of `src/app/` that the `exports` map of the package's
 * `package.json` points at, or whose build in `dist/` it points at, which names the modules the package offers so that
 * a consumer imports them from the package instead of from deep paths.
 */
const isPackageEntry = (filename: string): boolean => {
  return pipe(
    packageRoot(filename),
    Option.flatMap((root) => {
      return Option.map(packageManifest(root), ({ entryModules }) => {
        return Array.contains(entryModules, relative(root, filename));
      });
    }),
    Option.getOrElse(Function.constFalse),
  );
};

/**
 * The reports of a named export: its source, or the imported bindings it exports.
 */
const reportNamedExport = (context: Context, node: ESTree.ExportNamedDeclaration): void => {
  if (Predicate.isNotNull(node.source)) {
    context.report({
      messageId: 'reExport',
      node,
    });

    return;
  }

  Array.forEach(node.specifiers, (specifier) => {
    if (isImportBindingNode(context.sourceCode, specifier.local)) {
      context.report({
        messageId: 'reExport',
        node: specifier,
      });
    }
  });
};

/**
 * The visitors that report the re-exports of a module.
 */
const reExportVisitors = (context: Context) => {
  return {
    ExportAllDeclaration: (node: ESTree.ExportAllDeclaration) => {
      context.report({
        messageId: 'reExport',
        node,
      });
    },
    ExportDefaultDeclaration: (node: ESTree.ExportDefaultDeclaration) => {
      const exportsImport = Option.exists(defaultExpression(node.declaration), (expression) => {
        return isImportBindingNode(context.sourceCode, expression);
      });

      if (exportsImport) {
        context.report({
          messageId: 'reExport',
          node,
        });
      }
    },
    ExportNamedDeclaration: (node: ESTree.ExportNamedDeclaration) => {
      reportNamedExport(context, node);
    },
  };
};

/**
 * Bans re-exports, the stuff of barrels: `export * from`, `export { name } from`, and exporting an imported binding
 * (`import { a } …; export { a }`, `export default a`). A module exports what it declares, and its users import each
 * name from the module that declares it. A package's entry, a module of `src/app/` its `exports` map stands for, is the
 * one place that names what the package offers, so it is exempt.
 */
export const noReExport = defineRule({
  create: (context) => {
    if (isPackageEntry(context.filename)) {
      return {};
    }

    return reExportVisitors(context);
  },
  meta: {
    docs: {
      description: 'Disallow re-exports; import each name from the module that declares it.',
    },
    messages: {
      reExport: 'Remove this re-export. Import the name from the module that declares it instead of from a barrel.',
    },
    type: 'suggestion',
  },
});
