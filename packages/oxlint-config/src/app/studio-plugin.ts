import { definePlugin } from 'vite-plus/lint/plugins';

import { childNamedMessages } from './lint/child-named-messages.ts';
import { commandInIssuerFile } from './lint/command-in-issuer-file.ts';
import { componentFileKind } from './lint/component-file-kind.ts';
import { componentNamePrefix } from './lint/component-name-prefix.ts';
import { componentPropsDoc } from './lint/component-props-doc.ts';
import { consistentServiceDefinition } from './lint/consistent-service-definition.ts';
import { declaredDependencies } from './lint/declared-dependencies.ts';
import { dictionaryTypeAlias } from './lint/dictionary-type-alias.ts';
import { eachObjectRows } from './lint/each-object-rows.ts';
import { effectFnSpanName } from './lint/effect-fn-span-name.ts';
import { effectUiTestFileKind } from './lint/effect-ui-test-file-kind.ts';
import { failureModuleName } from './lint/failure-module-name.ts';
import { logEventName } from './lint/log-event-name.ts';
import { noArrayDestructuring } from './lint/no-array-destructuring.ts';
import { noArrayFilterMap } from './lint/no-array-filter-map.ts';
import { noArrayLengthComparison } from './lint/no-array-length-comparison.ts';
import { noAsConst } from './lint/no-as-const.ts';
import { noCatchCause } from './lint/no-catch-cause.ts';
import { noChainedTypeAssertions } from './lint/no-chained-type-assertions.ts';
import { noChangedAfterLoaded } from './lint/no-changed-after-loaded.ts';
import { noConditionalEmptyObjectSpread } from './lint/no-conditional-empty-object-spread.ts';
import { noDetachedEffectRun } from './lint/no-detached-effect-run.ts';
import { noDiscardedOptionMap } from './lint/no-discarded-option-map.ts';
import { noDomOutsidePrimitives } from './lint/no-dom-outside-primitives.ts';
import { noDurationString } from './lint/no-duration-string.ts';
import { noEffectFnPipe } from './lint/no-effect-fn-pipe.ts';
import { noEffectFromResult } from './lint/no-effect-from-result.ts';
import { noEffectGenWrapper } from './lint/no-effect-gen-wrapper.ts';
import { noEffectPromise } from './lint/no-effect-promise.ts';
import { noEffectRunInComponents } from './lint/no-effect-run-in-components.ts';
import { noEncodedFailureCause } from './lint/no-encoded-failure-cause.ts';
import { noExpectedPromiseDefect } from './lint/no-expected-promise-defect.ts';
import { noForkInLayer } from './lint/no-fork-in-layer.ts';
import { noImmediateDataLastCall } from './lint/no-immediate-data-last-call.ts';
import { noImportInPageFunction } from './lint/no-import-in-page-function.ts';
import { noInlineCodec } from './lint/no-inline-codec.ts';
import { noInlineParameterTypes } from './lint/no-inline-parameter-types.ts';
import { noInstanceof } from './lint/no-instanceof.ts';
import { noInterpolatedJson } from './lint/no-interpolated-json.ts';
import { noKnownValueWidening } from './lint/no-known-value-widening.ts';
import { noLongBooleanExpression } from './lint/no-long-boolean-expression.ts';
import { noLoops } from './lint/no-loops.ts';
import { noManualEffectErrorTag } from './lint/no-manual-effect-error-tag.ts';
import { noManualSemaphorePermits } from './lint/no-manual-semaphore-permits.ts';
import { noManualTagComparison } from './lint/no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from './lint/no-manual-tagged-construction.ts';
import { noModuleMocking } from './lint/no-module-mocking.ts';
import { noModuleScopeRun } from './lint/no-module-scope-run.ts';
import { noMutation } from './lint/no-mutation.ts';
import { noObjectParameters } from './lint/no-object-parameters.ts';
import { noOptionalUndefined } from './lint/no-optional-undefined.ts';
import { noPipeFlatMap } from './lint/no-pipe-flat-map.ts';
import { noRawChildProcessSpawn } from './lint/no-raw-child-process-spawn.ts';
import { noReExport } from './lint/no-re-export.ts';
import { noReduceAccumulatorCopy } from './lint/no-reduce-accumulator-copy.ts';
import { noRedundantTestServices } from './lint/no-redundant-test-services.ts';
import { noReflectApply } from './lint/no-reflect-apply.ts';
import { noReflectGet } from './lint/no-reflect-get.ts';
import { noReturnTernary } from './lint/no-return-ternary.ts';
import { noReturnType } from './lint/no-return-type.ts';
import { noRuntimeTypeof } from './lint/no-runtime-typeof.ts';
import { noSceneStart } from './lint/no-scene-start.ts';
import { noSchemaOptional } from './lint/no-schema-optional.ts';
import { noSensitiveLogAnnotations } from './lint/no-sensitive-log-annotations.ts';
import { noServiceConstructorImports } from './lint/no-service-constructor-imports.ts';
import { noForbiddenTermInSymbolNames } from './lint/no-shape-in-symbol-names.ts';
import { noSharedMemoryHistory } from './lint/no-shared-memory-history.ts';
import { noSkeletonComponents } from './lint/no-skeleton-components.ts';
import { noSqlTransaction } from './lint/no-sql-transaction.ts';
import { noThrow } from './lint/no-throw.ts';
import { noTryCatchInTests } from './lint/no-try-catch-in-tests.ts';
import { noUnknownAssertionType } from './lint/no-unknown-assertion-type.ts';
import { noUnknownParameters } from './lint/no-unknown-parameters.ts';
import { noUnknownReturns } from './lint/no-unknown-returns.ts';
import { noUnknownTypeAliases } from './lint/no-unknown-type-aliases.ts';
import { noUnsafeDictionaryType } from './lint/no-unsafe-dictionary-type.ts';
import { noUnsafeEffectApis } from './lint/no-unsafe-effect-apis.ts';
import { noUntypedOptionNoneFallback } from './lint/no-untyped-option-none-fallback.ts';
import { noUrlConstructor } from './lint/no-url-constructor.ts';
import { noVitestSpies } from './lint/no-vitest-spies.ts';
import { noWidenThenAssert } from './lint/no-widen-then-assert.ts';
import { noWorkerEnvironmentImport } from './lint/no-worker-environment-import.ts';
import { oneComponentPerFile } from './lint/one-component-per-file.ts';
import { packageLayout } from './lint/package-layout.ts';
import { pagePlacement } from './lint/page-placement.ts';
import { pastTenseMessages } from './lint/past-tense-messages.ts';
import { pickCapturedContext } from './lint/pick-captured-context.ts';
import { preferChaiAssert } from './lint/prefer-chai-assert.ts';
import { preferEffectMatch } from './lint/prefer-effect-match.ts';
import { preferFunctionConstant } from './lint/prefer-function-constant.ts';
import { preferLookupTable } from './lint/prefer-lookup-table.ts';
import { preferMutableRefStep } from './lint/prefer-mutable-ref-step.ts';
import { preferNonEmptyElement } from './lint/prefer-non-empty-element.ts';
import { preferNullishPredicate } from './lint/prefer-nullish-predicate.ts';
import { preferNumberStep } from './lint/prefer-number-step.ts';
import { preferPipe } from './lint/prefer-pipe.ts';
import { preferPredicateCallback } from './lint/prefer-predicate-callback.ts';
import { preferPredicateCombinators } from './lint/prefer-predicate-combinators.ts';
import { preferPredicateGuard } from './lint/prefer-predicate-guard.ts';
import { preferPredicateType } from './lint/prefer-predicate-type.ts';
import { preferStringConcat } from './lint/prefer-string-concat.ts';
import { preferStructAssign } from './lint/prefer-struct-assign.ts';
import { readonlyTypes } from './lint/readonly-types.ts';
import { redactedSecretConfig } from './lint/redacted-secret-config.ts';
import { requireBlockComments } from './lint/require-block-comments.ts';
import { requireBrandedIds } from './lint/require-branded-ids.ts';
import { requireChildProcessForceKill } from './lint/require-child-process-force-kill.ts';
import { requireChildProcessStdin } from './lint/require-child-process-stdin.ts';
import { requireMultilineObjects } from './lint/require-multiline-objects.ts';
import { requireReadableSpacing } from './lint/require-readable-spacing.ts';
import { requireSafetyCommentForTypeAssertion } from './lint/require-safety-comment-for-type-assertion.ts';
import { requireServiceOf } from './lint/require-service-of.ts';
import { requireSettleCall } from './lint/require-settle-call.ts';
import { resultFunctionName } from './lint/result-function-name.ts';
import { serviceBindingName } from './lint/service-binding-name.ts';
import { singleServiceModule } from './lint/single-service-module.ts';
import { singleTopLevelSuite } from './lint/single-top-level-suite.ts';
import { testHostBeneathAppLayers } from './lint/test-host-beneath-app-layers.ts';
import { uiDefinitionName } from './lint/ui-definition-name.ts';
import { uiSchemaTypeName } from './lint/ui-schema-type-name.ts';
import { viewFunctionCase } from './lint/view-function-case.ts';
import { viewFunctionOptions } from './lint/view-function-options.ts';
import { vitestEnvironmentFirst } from './lint/vitest-environment-first.ts';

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
    'component-props-doc': componentPropsDoc,
    'consistent-service-definition': consistentServiceDefinition,
    'declared-dependencies': declaredDependencies,
    'dictionary-type-alias': dictionaryTypeAlias,
    'each-object-rows': eachObjectRows,
    'effect-fn-span-name': effectFnSpanName,
    'effect-ui-test-file-kind': effectUiTestFileKind,
    'failure-module-name': failureModuleName,
    'log-event-name': logEventName,
    'no-array-destructuring': noArrayDestructuring,
    'no-array-filter-map': noArrayFilterMap,
    'no-array-length-comparison': noArrayLengthComparison,
    'no-as-const': noAsConst,
    'no-catch-cause': noCatchCause,
    'no-chained-type-assertions': noChainedTypeAssertions,
    'no-changed-after-loaded': noChangedAfterLoaded,
    'no-conditional-empty-object-spread': noConditionalEmptyObjectSpread,
    'no-detached-effect-run': noDetachedEffectRun,
    'no-discarded-option-map': noDiscardedOptionMap,
    'no-dom-outside-primitives': noDomOutsidePrimitives,
    'no-duration-string': noDurationString,
    'no-effect-fn-pipe': noEffectFnPipe,
    'no-effect-from-result': noEffectFromResult,
    'no-effect-gen-wrapper': noEffectGenWrapper,
    'no-effect-promise': noEffectPromise,
    'no-effect-run-in-components': noEffectRunInComponents,
    'no-encoded-failure-cause': noEncodedFailureCause,
    'no-expected-promise-defect': noExpectedPromiseDefect,
    'no-fork-in-layer': noForkInLayer,
    'no-immediate-data-last-call': noImmediateDataLastCall,
    'no-import-in-page-function': noImportInPageFunction,
    'no-inline-codec': noInlineCodec,
    'no-inline-parameter-types': noInlineParameterTypes,
    'no-instanceof': noInstanceof,
    'no-interpolated-json': noInterpolatedJson,
    'no-known-value-widening': noKnownValueWidening,
    'no-long-boolean-expression': noLongBooleanExpression,
    'no-loops': noLoops,
    'no-manual-effect-error-tag': noManualEffectErrorTag,
    'no-manual-semaphore-permits': noManualSemaphorePermits,
    'no-manual-tag-comparison': noManualTagComparison,
    'no-manual-tagged-construction': noManualTaggedConstruction,
    'no-module-mocking': noModuleMocking,
    'no-module-scope-run': noModuleScopeRun,
    'no-mutation': noMutation,
    'no-object-parameters': noObjectParameters,
    'no-optional-undefined': noOptionalUndefined,
    'no-pipe-flat-map': noPipeFlatMap,
    'no-raw-child-process-spawn': noRawChildProcessSpawn,
    'no-re-export': noReExport,
    'no-reduce-accumulator-copy': noReduceAccumulatorCopy,
    'no-redundant-test-services': noRedundantTestServices,
    'no-reflect-apply': noReflectApply,
    'no-reflect-get': noReflectGet,
    'no-return-ternary': noReturnTernary,
    'no-return-type': noReturnType,
    'no-runtime-typeof': noRuntimeTypeof,
    'no-scene-start': noSceneStart,
    'no-schema-optional': noSchemaOptional,
    'no-sensitive-log-annotations': noSensitiveLogAnnotations,
    'no-service-constructor-imports': noServiceConstructorImports,
    'no-shape-in-symbol-names': noForbiddenTermInSymbolNames,
    'no-shared-memory-history': noSharedMemoryHistory,
    'no-skeleton-components': noSkeletonComponents,
    'no-sql-transaction': noSqlTransaction,
    'no-throw': noThrow,
    'no-try-catch-in-tests': noTryCatchInTests,
    'no-unknown-assertion-type': noUnknownAssertionType,
    'no-unknown-parameters': noUnknownParameters,
    'no-unknown-returns': noUnknownReturns,
    'no-unknown-type-aliases': noUnknownTypeAliases,
    'no-unsafe-dictionary-type': noUnsafeDictionaryType,
    'no-unsafe-effect-apis': noUnsafeEffectApis,
    'no-untyped-option-none-fallback': noUntypedOptionNoneFallback,
    'no-url-constructor': noUrlConstructor,
    'no-vitest-spies': noVitestSpies,
    'no-widen-then-assert': noWidenThenAssert,
    'no-worker-environment-import': noWorkerEnvironmentImport,
    'one-component-per-file': oneComponentPerFile,
    'package-layout': packageLayout,
    'page-placement': pagePlacement,
    'past-tense-messages': pastTenseMessages,
    'pick-captured-context': pickCapturedContext,
    'prefer-chai-assert': preferChaiAssert,
    'prefer-effect-match': preferEffectMatch,
    'prefer-function-constant': preferFunctionConstant,
    'prefer-lookup-table': preferLookupTable,
    'prefer-mutable-ref-step': preferMutableRefStep,
    'prefer-non-empty-element': preferNonEmptyElement,
    'prefer-nullish-predicate': preferNullishPredicate,
    'prefer-number-step': preferNumberStep,
    'prefer-pipe': preferPipe,
    'prefer-predicate-callback': preferPredicateCallback,
    'prefer-predicate-combinators': preferPredicateCombinators,
    'prefer-predicate-guard': preferPredicateGuard,
    'prefer-predicate-type': preferPredicateType,
    'prefer-string-concat': preferStringConcat,
    'prefer-struct-assign': preferStructAssign,
    'readonly-types': readonlyTypes,
    'redacted-secret-config': redactedSecretConfig,
    'require-block-comments': requireBlockComments,
    'require-branded-ids': requireBrandedIds,
    'require-child-process-force-kill': requireChildProcessForceKill,
    'require-child-process-stdin': requireChildProcessStdin,
    'require-multiline-objects': requireMultilineObjects,
    'require-readable-spacing': requireReadableSpacing,
    'require-safety-comment-for-type-assertion': requireSafetyCommentForTypeAssertion,
    'require-service-of': requireServiceOf,
    'require-settle-call': requireSettleCall,
    'result-function-name': resultFunctionName,
    'service-binding-name': serviceBindingName,
    'single-service-module': singleServiceModule,
    'single-top-level-suite': singleTopLevelSuite,
    'test-host-beneath-app-layers': testHostBeneathAppLayers,
    'ui-definition-name': uiDefinitionName,
    'ui-schema-type-name': uiSchemaTypeName,
    'view-function-case': viewFunctionCase,
    'view-function-options': viewFunctionOptions,
    'vitest-environment-first': vitestEnvironmentFirst,
  },
});
