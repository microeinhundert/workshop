import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether a node reads an import binding of the module: the barrel's `import { a } …; export { a }`.
 */
const isImportBinding = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(sourceCode, identifier), (variable) => {
        return Array.some(variable.defs, (definition) => {
          return definition.type === 'ImportBinding';
        });
      });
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
 * Bans re-exports, the stuff of barrels: `export * from`, `export { name } from`, and exporting an imported binding
 * (`import { a } …; export { a }`, `export default a`). A module exports what it declares, and its users import each
 * name from the module that declares it.
 */
export const noReExport = defineRule({
  create: (context) => {
    /**
     * Reports a re-export.
     */
    const report = (node: ESTree.Node) => {
      context.report({
        messageId: 'reExport',
        node,
      });
    };

    return {
      ExportAllDeclaration: report,
      ExportDefaultDeclaration: (node) => {
        const exportsImport = Option.exists(defaultExpression(node.declaration), (expression) => {
          return isImportBinding(context.sourceCode, expression);
        });

        if (exportsImport) {
          report(node);
        }
      },
      ExportNamedDeclaration: (node) => {
        if (Predicate.isNotNull(node.source)) {
          report(node);

          return;
        }

        Array.forEach(node.specifiers, (specifier) => {
          if (isImportBinding(context.sourceCode, specifier.local)) {
            report(specifier);
          }
        });
      },
    };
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
