import { definePlugin } from 'vite-plus/lint/plugins';

import { hexagonalArchitecture } from './rules/hexagonal-architecture.ts';
import { noReturnTernary } from './rules/no-return-ternary.ts';
import { paddedModuleStatements } from './rules/padded-module-statements.ts';
import { requireBlockComments } from './rules/require-block-comments.ts';

/**
 * Studio conventions that no built-in Oxlint rule expresses.
 */
export default definePlugin({
  meta: { name: 'studio' },
  rules: {
    'hexagonal-architecture': hexagonalArchitecture,
    'no-return-ternary': noReturnTernary,
    'padded-module-statements': paddedModuleStatements,
    'require-block-comments': requireBlockComments,
  },
});
