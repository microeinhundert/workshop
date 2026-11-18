import { definePlugin } from 'vite-plus/lint/plugins';

import { hexagonalArchitecture } from './rules/hexagonal-architecture.ts';
import { noMutation } from './rules/no-mutation.ts';
import { noReturnTernary } from './rules/no-return-ternary.ts';
import { readonlyTypes } from './rules/readonly-types.ts';
import { requireBlockComments } from './rules/require-block-comments.ts';

/**
 * Studio conventions that no built-in Oxlint rule expresses.
 */
export default definePlugin({
  meta: { name: 'studio' },
  rules: {
    'hexagonal-architecture': hexagonalArchitecture,
    'no-mutation': noMutation,
    'no-return-ternary': noReturnTernary,
    'readonly-types': readonlyTypes,
    'require-block-comments': requireBlockComments,
  },
});
