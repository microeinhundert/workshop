import { relative } from 'node:path';

import { defineRule } from 'vite-plus/lint/plugins';

import { dependencyViolation } from '../../architecture.ts';

/**
 * Enforces the layer order and hexagonal role boundaries declared in `tooling/architecture.ts`.
 */
export const hexagonalArchitecture = defineRule({
  create: (context) => {
    const sourcePath = relative(context.cwd, context.filename);

    /**
     * Reports an import source that breaks the architecture.
     */
    const check = (node: { source?: null | { type: string; value?: unknown } }) => {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') {
        return;
      }
      const violation = dependencyViolation(sourcePath, specifier);
      if (violation === null) {
        return;
      }
      context.report({ data: { violation }, messageId: 'violation', node: node.source as never });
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
