import { relative } from 'node:path';

import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { dependencyViolation } from '../../architecture.ts';

/**
 * Statements and expressions that load another module through a `source` specifier.
 */
type ModuleReference = ESTree.ExportAllDeclaration | ESTree.ExportNamedDeclaration | ESTree.ImportDeclaration | ESTree.ImportExpression;

/**
 * Enforces the layer order and hexagonal role boundaries declared in `tooling/architecture.ts`.
 */
export const hexagonalArchitecture = defineRule({
  create: (context) => {
    const sourcePath = relative(context.cwd, context.filename);

    /**
     * Reports a module specifier that breaks the architecture.
     * Local re-exports (`export { x }`) and computed dynamic imports have no static specifier and are skipped.
     */
    const check = ({ source }: ModuleReference) => {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') {
        return;
      }

      const violation = dependencyViolation(sourcePath, source.value);

      if (violation === null) {
        return;
      }

      context.report({ data: { violation }, messageId: 'violation', node: source });
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
    };
  },
  meta: {
    messages: {
      violation: 'Hexagonal architecture: {{violation}}',
    },
  },
});
