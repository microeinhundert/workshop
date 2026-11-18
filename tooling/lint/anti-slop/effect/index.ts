import { definePlugin } from 'vite-plus/lint/plugins';

import { noManualEffectErrorTag } from './rules/no-manual-effect-error-tag.ts';
import { noManualTagComparison } from './rules/no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from './rules/no-manual-tagged-construction.ts';
import { noServiceConstructorImports } from './rules/no-service-constructor-imports.ts';
import { preferEffectMatch } from './rules/prefer-effect-match.ts';

/**
 * Opt-in rules for Effect code: tagged values, tagged errors and service construction.
 */
export default definePlugin({
  meta: { name: 'anti-slop-effect' },
  rules: {
    'no-manual-effect-error-tag': noManualEffectErrorTag,
    'no-manual-tag-comparison': noManualTagComparison,
    'no-manual-tagged-construction': noManualTaggedConstruction,
    'no-service-constructor-imports': noServiceConstructorImports,
    'prefer-effect-match': preferEffectMatch,
  },
});
