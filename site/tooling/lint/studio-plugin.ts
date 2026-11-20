import { definePlugin } from 'vite-plus/lint/plugins';

import { hexagonalArchitecture } from './rules/hexagonal-architecture.ts';
import { noArrayFilterMap } from './rules/no-array-filter-map.ts';
import { noChainedTypeAssertions } from './rules/no-chained-type-assertions.ts';
import { noConditionalEmptyObjectSpread } from './rules/no-conditional-empty-object-spread.ts';
import { noInstanceof } from './rules/no-instanceof.ts';
import { noKnownValueWidening } from './rules/no-known-value-widening.ts';
import { noManualEffectErrorTag } from './rules/no-manual-effect-error-tag.ts';
import { noManualTagComparison } from './rules/no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from './rules/no-manual-tagged-construction.ts';
import { noModuleMocking } from './rules/no-module-mocking.ts';
import { noMutation } from './rules/no-mutation.ts';
import { noObjectParameters } from './rules/no-object-parameters.ts';
import { noReduceAccumulatorCopy } from './rules/no-reduce-accumulator-copy.ts';
import { noReflectApply } from './rules/no-reflect-apply.ts';
import { noReflectGet } from './rules/no-reflect-get.ts';
import { noReturnTernary } from './rules/no-return-ternary.ts';
import { noRuntimeTypeof } from './rules/no-runtime-typeof.ts';
import { noServiceConstructorImports } from './rules/no-service-constructor-imports.ts';
import { noForbiddenTermInSymbolNames } from './rules/no-shape-in-symbol-names.ts';
import { noUnknownParameters } from './rules/no-unknown-parameters.ts';
import { noUnknownReturns } from './rules/no-unknown-returns.ts';
import { noUnknownTypeAliases } from './rules/no-unknown-type-aliases.ts';
import { noUnsafeDictionaryType } from './rules/no-unsafe-dictionary-type.ts';
import { noWidenThenAssert } from './rules/no-widen-then-assert.ts';
import { preferEffectMatch } from './rules/prefer-effect-match.ts';
import { readonlyTypes } from './rules/readonly-types.ts';
import { requireBlockComments } from './rules/require-block-comments.ts';
import { requireReadableSpacing } from './rules/require-readable-spacing.ts';
import { requireSafetyCommentForTypeAssertion } from './rules/require-safety-comment-for-type-assertion.ts';

/**
 * The Studio's house rules: project conventions, type-evidence and readability rules, and Effect idioms that no
 * built-in Oxlint rule expresses.
 */
export default definePlugin({
  meta: { name: 'studio' },
  rules: {
    'hexagonal-architecture': hexagonalArchitecture,
    'no-array-filter-map': noArrayFilterMap,
    'no-chained-type-assertions': noChainedTypeAssertions,
    'no-conditional-empty-object-spread': noConditionalEmptyObjectSpread,
    'no-instanceof': noInstanceof,
    'no-known-value-widening': noKnownValueWidening,
    'no-manual-effect-error-tag': noManualEffectErrorTag,
    'no-manual-tag-comparison': noManualTagComparison,
    'no-manual-tagged-construction': noManualTaggedConstruction,
    'no-module-mocking': noModuleMocking,
    'no-mutation': noMutation,
    'no-object-parameters': noObjectParameters,
    'no-reduce-accumulator-copy': noReduceAccumulatorCopy,
    'no-reflect-apply': noReflectApply,
    'no-reflect-get': noReflectGet,
    'no-return-ternary': noReturnTernary,
    'no-runtime-typeof': noRuntimeTypeof,
    'no-service-constructor-imports': noServiceConstructorImports,
    'no-shape-in-symbol-names': noForbiddenTermInSymbolNames,
    'no-unknown-parameters': noUnknownParameters,
    'no-unknown-returns': noUnknownReturns,
    'no-unknown-type-aliases': noUnknownTypeAliases,
    'no-unsafe-dictionary-type': noUnsafeDictionaryType,
    'no-widen-then-assert': noWidenThenAssert,
    'prefer-effect-match': preferEffectMatch,
    'readonly-types': readonlyTypes,
    'require-block-comments': requireBlockComments,
    'require-readable-spacing': requireReadableSpacing,
    'require-safety-comment-for-type-assertion': requireSafetyCommentForTypeAssertion,
  },
});
