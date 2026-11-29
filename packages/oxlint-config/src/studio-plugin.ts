import { definePlugin } from 'vite-plus/lint/plugins';

import { childNamedMessages } from './rules/child-named-messages.ts';
import { commandInIssuerFile } from './rules/command-in-issuer-file.ts';
import { componentFileKind } from './rules/component-file-kind.ts';
import { componentNamePrefix } from './rules/component-name-prefix.ts';
import { consistentServiceDefinition } from './rules/consistent-service-definition.ts';
import { effectFnSpanName } from './rules/effect-fn-span-name.ts';
import { effectUiTestFileKind } from './rules/effect-ui-test-file-kind.ts';
import { noArrayFilterMap } from './rules/no-array-filter-map.ts';
import { noAsConst } from './rules/no-as-const.ts';
import { noCatchCause } from './rules/no-catch-cause.ts';
import { noChainedTypeAssertions } from './rules/no-chained-type-assertions.ts';
import { noChangedAfterLoaded } from './rules/no-changed-after-loaded.ts';
import { noConditionalEmptyObjectSpread } from './rules/no-conditional-empty-object-spread.ts';
import { noDetachedEffectRun } from './rules/no-detached-effect-run.ts';
import { noDiscardedOptionMap } from './rules/no-discarded-option-map.ts';
import { noDomOutsidePrimitives } from './rules/no-dom-outside-primitives.ts';
import { noDurationString } from './rules/no-duration-string.ts';
import { noEffectGenWrapper } from './rules/no-effect-gen-wrapper.ts';
import { noEffectPromise } from './rules/no-effect-promise.ts';
import { noEffectRunInComponents } from './rules/no-effect-run-in-components.ts';
import { noEncodedFailureCause } from './rules/no-encoded-failure-cause.ts';
import { noForkInLayer } from './rules/no-fork-in-layer.ts';
import { noImmediateDataLastCall } from './rules/no-immediate-data-last-call.ts';
import { noImportInPageFunction } from './rules/no-import-in-page-function.ts';
import { noInlineCodec } from './rules/no-inline-codec.ts';
import { noInlineParameterTypes } from './rules/no-inline-parameter-types.ts';
import { noInstanceof } from './rules/no-instanceof.ts';
import { noInterpolatedJson } from './rules/no-interpolated-json.ts';
import { noKnownValueWidening } from './rules/no-known-value-widening.ts';
import { noLoops } from './rules/no-loops.ts';
import { noManualEffectErrorTag } from './rules/no-manual-effect-error-tag.ts';
import { noManualTagComparison } from './rules/no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from './rules/no-manual-tagged-construction.ts';
import { noModuleMocking } from './rules/no-module-mocking.ts';
import { noMutation } from './rules/no-mutation.ts';
import { noObjectParameters } from './rules/no-object-parameters.ts';
import { noOptionalUndefined } from './rules/no-optional-undefined.ts';
import { noReExport } from './rules/no-re-export.ts';
import { noReduceAccumulatorCopy } from './rules/no-reduce-accumulator-copy.ts';
import { noRedundantTestServices } from './rules/no-redundant-test-services.ts';
import { noReflectApply } from './rules/no-reflect-apply.ts';
import { noReflectGet } from './rules/no-reflect-get.ts';
import { noReturnTernary } from './rules/no-return-ternary.ts';
import { noReturnType } from './rules/no-return-type.ts';
import { noRuntimeTypeof } from './rules/no-runtime-typeof.ts';
import { noServiceConstructorImports } from './rules/no-service-constructor-imports.ts';
import { noForbiddenTermInSymbolNames } from './rules/no-shape-in-symbol-names.ts';
import { noSharedMemoryHistory } from './rules/no-shared-memory-history.ts';
import { noSkeletonComponents } from './rules/no-skeleton-components.ts';
import { noUnknownAssertionType } from './rules/no-unknown-assertion-type.ts';
import { noUnknownParameters } from './rules/no-unknown-parameters.ts';
import { noUnknownReturns } from './rules/no-unknown-returns.ts';
import { noUnknownTypeAliases } from './rules/no-unknown-type-aliases.ts';
import { noUnsafeDictionaryType } from './rules/no-unsafe-dictionary-type.ts';
import { noUnsafeEffectApis } from './rules/no-unsafe-effect-apis.ts';
import { noUrlConstructor } from './rules/no-url-constructor.ts';
import { noVitestSpies } from './rules/no-vitest-spies.ts';
import { noWidenThenAssert } from './rules/no-widen-then-assert.ts';
import { oneComponentPerFile } from './rules/one-component-per-file.ts';
import { packageLayout } from './rules/package-layout.ts';
import { pagePlacement } from './rules/page-placement.ts';
import { pastTenseMessages } from './rules/past-tense-messages.ts';
import { pickCapturedContext } from './rules/pick-captured-context.ts';
import { preferChaiAssert } from './rules/prefer-chai-assert.ts';
import { preferEffectMatch } from './rules/prefer-effect-match.ts';
import { preferFunctionConstant } from './rules/prefer-function-constant.ts';
import { preferPipe } from './rules/prefer-pipe.ts';
import { preferPredicateCallback } from './rules/prefer-predicate-callback.ts';
import { preferPredicateCombinators } from './rules/prefer-predicate-combinators.ts';
import { preferPredicateGuard } from './rules/prefer-predicate-guard.ts';
import { preferPredicateType } from './rules/prefer-predicate-type.ts';
import { preferStringConcat } from './rules/prefer-string-concat.ts';
import { preferStructAssign } from './rules/prefer-struct-assign.ts';
import { readonlyTypes } from './rules/readonly-types.ts';
import { requireBlockComments } from './rules/require-block-comments.ts';
import { requireBrandedIds } from './rules/require-branded-ids.ts';
import { requireChildProcessForceKill } from './rules/require-child-process-force-kill.ts';
import { requireMultilineObjects } from './rules/require-multiline-objects.ts';
import { requireReadableSpacing } from './rules/require-readable-spacing.ts';
import { requireSafetyCommentForTypeAssertion } from './rules/require-safety-comment-for-type-assertion.ts';
import { requireServiceOf } from './rules/require-service-of.ts';
import { requireSettleCall } from './rules/require-settle-call.ts';
import { testHostBeneathAppLayers } from './rules/test-host-beneath-app-layers.ts';
import { uiDefinitionName } from './rules/ui-definition-name.ts';
import { uiSchemaTypeName } from './rules/ui-schema-type-name.ts';
import { viewFunctionCase } from './rules/view-function-case.ts';
import { viewFunctionOptions } from './rules/view-function-options.ts';
import { vitestEnvironmentFirst } from './rules/vitest-environment-first.ts';

/**
 * The Studio's house rules: project conventions, type-evidence and readability rules, and Effect idioms that no
 * built-in Oxlint rule expresses.
 */
export default definePlugin({
  meta: {
    name: 'studio',
  },
  rules: {
    'child-named-messages': childNamedMessages,
    'command-in-issuer-file': commandInIssuerFile,
    'component-file-kind': componentFileKind,
    'component-name-prefix': componentNamePrefix,
    'consistent-service-definition': consistentServiceDefinition,
    'effect-fn-span-name': effectFnSpanName,
    'effect-ui-test-file-kind': effectUiTestFileKind,
    'no-array-filter-map': noArrayFilterMap,
    'no-as-const': noAsConst,
    'no-catch-cause': noCatchCause,
    'no-chained-type-assertions': noChainedTypeAssertions,
    'no-changed-after-loaded': noChangedAfterLoaded,
    'no-conditional-empty-object-spread': noConditionalEmptyObjectSpread,
    'no-detached-effect-run': noDetachedEffectRun,
    'no-discarded-option-map': noDiscardedOptionMap,
    'no-dom-outside-primitives': noDomOutsidePrimitives,
    'no-duration-string': noDurationString,
    'no-effect-gen-wrapper': noEffectGenWrapper,
    'no-effect-promise': noEffectPromise,
    'no-effect-run-in-components': noEffectRunInComponents,
    'no-encoded-failure-cause': noEncodedFailureCause,
    'no-fork-in-layer': noForkInLayer,
    'no-immediate-data-last-call': noImmediateDataLastCall,
    'no-import-in-page-function': noImportInPageFunction,
    'no-inline-codec': noInlineCodec,
    'no-inline-parameter-types': noInlineParameterTypes,
    'no-instanceof': noInstanceof,
    'no-interpolated-json': noInterpolatedJson,
    'no-known-value-widening': noKnownValueWidening,
    'no-loops': noLoops,
    'no-manual-effect-error-tag': noManualEffectErrorTag,
    'no-manual-tag-comparison': noManualTagComparison,
    'no-manual-tagged-construction': noManualTaggedConstruction,
    'no-module-mocking': noModuleMocking,
    'no-mutation': noMutation,
    'no-object-parameters': noObjectParameters,
    'no-optional-undefined': noOptionalUndefined,
    'no-re-export': noReExport,
    'no-reduce-accumulator-copy': noReduceAccumulatorCopy,
    'no-redundant-test-services': noRedundantTestServices,
    'no-reflect-apply': noReflectApply,
    'no-reflect-get': noReflectGet,
    'no-return-ternary': noReturnTernary,
    'no-return-type': noReturnType,
    'no-runtime-typeof': noRuntimeTypeof,
    'no-service-constructor-imports': noServiceConstructorImports,
    'no-shape-in-symbol-names': noForbiddenTermInSymbolNames,
    'no-shared-memory-history': noSharedMemoryHistory,
    'no-skeleton-components': noSkeletonComponents,
    'no-unknown-assertion-type': noUnknownAssertionType,
    'no-unknown-parameters': noUnknownParameters,
    'no-unknown-returns': noUnknownReturns,
    'no-unknown-type-aliases': noUnknownTypeAliases,
    'no-unsafe-dictionary-type': noUnsafeDictionaryType,
    'no-unsafe-effect-apis': noUnsafeEffectApis,
    'no-url-constructor': noUrlConstructor,
    'no-vitest-spies': noVitestSpies,
    'no-widen-then-assert': noWidenThenAssert,
    'one-component-per-file': oneComponentPerFile,
    'package-layout': packageLayout,
    'page-placement': pagePlacement,
    'past-tense-messages': pastTenseMessages,
    'pick-captured-context': pickCapturedContext,
    'prefer-chai-assert': preferChaiAssert,
    'prefer-effect-match': preferEffectMatch,
    'prefer-function-constant': preferFunctionConstant,
    'prefer-pipe': preferPipe,
    'prefer-predicate-callback': preferPredicateCallback,
    'prefer-predicate-combinators': preferPredicateCombinators,
    'prefer-predicate-guard': preferPredicateGuard,
    'prefer-predicate-type': preferPredicateType,
    'prefer-string-concat': preferStringConcat,
    'prefer-struct-assign': preferStructAssign,
    'readonly-types': readonlyTypes,
    'require-block-comments': requireBlockComments,
    'require-branded-ids': requireBrandedIds,
    'require-child-process-force-kill': requireChildProcessForceKill,
    'require-multiline-objects': requireMultilineObjects,
    'require-readable-spacing': requireReadableSpacing,
    'require-safety-comment-for-type-assertion': requireSafetyCommentForTypeAssertion,
    'require-service-of': requireServiceOf,
    'require-settle-call': requireSettleCall,
    'test-host-beneath-app-layers': testHostBeneathAppLayers,
    'ui-definition-name': uiDefinitionName,
    'ui-schema-type-name': uiSchemaTypeName,
    'view-function-case': viewFunctionCase,
    'view-function-options': viewFunctionOptions,
    'vitest-environment-first': vitestEnvironmentFirst,
  },
});
