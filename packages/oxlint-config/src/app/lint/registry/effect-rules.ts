import { commandInIssuerFile } from '../command-in-issuer-file.ts';
import { consistentServiceDefinition } from '../consistent-service-definition.ts';
import { effectFnSpanName } from '../effect-fn-span-name.ts';
import { failureModuleName } from '../failure-module-name.ts';
import { logEventName } from '../log-event-name.ts';
import { noAwaitedStreamCancel } from '../no-awaited-stream-cancel.ts';
import { noBareLayerProvide } from '../no-bare-layer-provide.ts';
import { noByteArithmetic } from '../no-byte-arithmetic.ts';
import { noCatchCause } from '../no-catch-cause.ts';
import { noDetachedEffectRun } from '../no-detached-effect-run.ts';
import { noDiscardedFailureCause } from '../no-discarded-failure-cause.ts';
import { noDiscardedOptionMap } from '../no-discarded-option-map.ts';
import { noDurationString } from '../no-duration-string.ts';
import { noEffectFnPipe } from '../no-effect-fn-pipe.ts';
import { noEffectFromResult } from '../no-effect-from-result.ts';
import { noEffectGenWrapper } from '../no-effect-gen-wrapper.ts';
import { noEffectNumberGlobals } from '../no-effect-number-globals.ts';
import { noEffectPromise } from '../no-effect-promise.ts';
import { noEncodedFailureCause } from '../no-encoded-failure-cause.ts';
import { noExpectedPromiseDefect } from '../no-expected-promise-defect.ts';
import { noForkInLayer } from '../no-fork-in-layer.ts';
import { noIgnoredTimeoutOption } from '../no-ignored-timeout-option.ts';
import { noImmediateDataLastCall } from '../no-immediate-data-last-call.ts';
import { noInlineCodec } from '../no-inline-codec.ts';
import { noInterpolatedJson } from '../no-interpolated-json.ts';
import { noManualEffectErrorTag } from '../no-manual-effect-error-tag.ts';
import { noManualScopeTransfer } from '../no-manual-scope-transfer.ts';
import { noManualSemaphorePermits } from '../no-manual-semaphore-permits.ts';
import { noManualTagComparison } from '../no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from '../no-manual-tagged-construction.ts';
import { noModuleScopeRun } from '../no-module-scope-run.ts';
import { noNumberConstructor } from '../no-number-constructor.ts';
import { noOptionInFilterMap } from '../no-option-in-filter-map.ts';
import { noPipeFlatMap } from '../no-pipe-flat-map.ts';
import { noRawChildProcessSpawn } from '../no-raw-child-process-spawn.ts';
import { noReduceAccumulatorCopy } from '../no-reduce-accumulator-copy.ts';
import { noRedundantSuspend } from '../no-redundant-suspend.ts';
import { noResultMatchAfterEffectResult } from '../no-result-match-after-effect-result.ts';
import { noSchemaOptional } from '../no-schema-optional.ts';
import { noSensitiveLogAnnotations } from '../no-sensitive-log-annotations.ts';
import { noServiceConstructorImports } from '../no-service-constructor-imports.ts';
import { noSilentCommandFailure } from '../no-silent-command-failure.ts';
import { noSqlTransaction } from '../no-sql-transaction.ts';
import { noSwallowedConfigError } from '../no-swallowed-config-error.ts';
import { noSwallowedFileSystemError } from '../no-swallowed-file-system-error.ts';
import { noUnboundFailureMake } from '../no-unbound-failure-make.ts';
import { noUnboundedByteBuffer } from '../no-unbounded-byte-buffer.ts';
import { noUncheckedDynamicRegexp } from '../no-unchecked-dynamic-regexp.ts';
import { noUnitNamedSpanConstant } from '../no-unit-named-span-constant.ts';
import { noUnsafeEffectApis } from '../no-unsafe-effect-apis.ts';
import { noUntypedOptionNoneFallback } from '../no-untyped-option-none-fallback.ts';
import { noUrlConstructor } from '../no-url-constructor.ts';
import { preferArrayDifference } from '../prefer-array-difference.ts';
import { preferArraySortWith } from '../prefer-array-sort-with.ts';
import { preferContainsWith } from '../prefer-contains-with.ts';
import { preferEffectIsSuccess } from '../prefer-effect-is-success.ts';
import { preferEffectMatch } from '../prefer-effect-match.ts';
import { preferFilterFromPredicate } from '../prefer-filter-from-predicate.ts';
import { preferFlatMapNullish } from '../prefer-flat-map-nullish.ts';
import { preferLiftThrowable } from '../prefer-lift-throwable.ts';
import { preferLookupTable } from '../prefer-lookup-table.ts';
import { preferMatchStatus } from '../prefer-match-status.ts';
import { preferMutableRefStep } from '../prefer-mutable-ref-step.ts';
import { preferNumberStep } from '../prefer-number-step.ts';
import { preferPipe } from '../prefer-pipe.ts';
import { preferRecordIsEmpty } from '../prefer-record-is-empty.ts';
import { preferStreamFromEffectDrain } from '../prefer-stream-from-effect-drain.ts';
import { preferStringMatch } from '../prefer-string-match.ts';
import { preferTaggedEnum } from '../prefer-tagged-enum.ts';
import { preferUnionMatchDataFirst } from '../prefer-union-match-data-first.ts';
import { redactedSecretConfig } from '../redacted-secret-config.ts';
import { requireChildProcessExtendEnv } from '../require-child-process-extend-env.ts';
import { requireChildProcessForceKill } from '../require-child-process-force-kill.ts';
import { requireChildProcessStdin } from '../require-child-process-stdin.ts';
import { requireServiceOf } from '../require-service-of.ts';
import { resultFunctionName } from '../result-function-name.ts';
import { serviceBindingName } from '../service-binding-name.ts';
import { singleServiceModule } from '../single-service-module.ts';
import { taggedErrorReasonUnion } from '../tagged-error-reason-union.ts';

/**
 * Rules on Effect idioms: services, failures, pipelines, logging and child processes.
 */
export const effectRules = {
  'command-in-issuer-file': commandInIssuerFile,
  'consistent-service-definition': consistentServiceDefinition,
  'effect-fn-span-name': effectFnSpanName,
  'failure-module-name': failureModuleName,
  'log-event-name': logEventName,
  'no-awaited-stream-cancel': noAwaitedStreamCancel,
  'no-bare-layer-provide': noBareLayerProvide,
  'no-byte-arithmetic': noByteArithmetic,
  'no-catch-cause': noCatchCause,
  'no-detached-effect-run': noDetachedEffectRun,
  'no-discarded-failure-cause': noDiscardedFailureCause,
  'no-discarded-option-map': noDiscardedOptionMap,
  'no-duration-string': noDurationString,
  'no-effect-fn-pipe': noEffectFnPipe,
  'no-effect-from-result': noEffectFromResult,
  'no-effect-gen-wrapper': noEffectGenWrapper,
  'no-effect-number-globals': noEffectNumberGlobals,
  'no-effect-promise': noEffectPromise,
  'no-encoded-failure-cause': noEncodedFailureCause,
  'no-expected-promise-defect': noExpectedPromiseDefect,
  'no-fork-in-layer': noForkInLayer,
  'no-ignored-timeout-option': noIgnoredTimeoutOption,
  'no-immediate-data-last-call': noImmediateDataLastCall,
  'no-inline-codec': noInlineCodec,
  'no-interpolated-json': noInterpolatedJson,
  'no-manual-effect-error-tag': noManualEffectErrorTag,
  'no-manual-scope-transfer': noManualScopeTransfer,
  'no-manual-semaphore-permits': noManualSemaphorePermits,
  'no-manual-tag-comparison': noManualTagComparison,
  'no-manual-tagged-construction': noManualTaggedConstruction,
  'no-module-scope-run': noModuleScopeRun,
  'no-number-constructor': noNumberConstructor,
  'no-option-in-filter-map': noOptionInFilterMap,
  'no-pipe-flat-map': noPipeFlatMap,
  'no-raw-child-process-spawn': noRawChildProcessSpawn,
  'no-reduce-accumulator-copy': noReduceAccumulatorCopy,
  'no-redundant-suspend': noRedundantSuspend,
  'no-result-match-after-effect-result': noResultMatchAfterEffectResult,
  'no-schema-optional': noSchemaOptional,
  'no-sensitive-log-annotations': noSensitiveLogAnnotations,
  'no-service-constructor-imports': noServiceConstructorImports,
  'no-silent-command-failure': noSilentCommandFailure,
  'no-sql-transaction': noSqlTransaction,
  'no-swallowed-config-error': noSwallowedConfigError,
  'no-swallowed-file-system-error': noSwallowedFileSystemError,
  'no-unbound-failure-make': noUnboundFailureMake,
  'no-unbounded-byte-buffer': noUnboundedByteBuffer,
  'no-unchecked-dynamic-regexp': noUncheckedDynamicRegexp,
  'no-unit-named-span-constant': noUnitNamedSpanConstant,
  'no-unsafe-effect-apis': noUnsafeEffectApis,
  'no-untyped-option-none-fallback': noUntypedOptionNoneFallback,
  'no-url-constructor': noUrlConstructor,
  'prefer-array-difference': preferArrayDifference,
  'prefer-array-sort-with': preferArraySortWith,
  'prefer-contains-with': preferContainsWith,
  'prefer-effect-is-success': preferEffectIsSuccess,
  'prefer-effect-match': preferEffectMatch,
  'prefer-filter-from-predicate': preferFilterFromPredicate,
  'prefer-flat-map-nullish': preferFlatMapNullish,
  'prefer-lift-throwable': preferLiftThrowable,
  'prefer-lookup-table': preferLookupTable,
  'prefer-match-status': preferMatchStatus,
  'prefer-mutable-ref-step': preferMutableRefStep,
  'prefer-number-step': preferNumberStep,
  'prefer-pipe': preferPipe,
  'prefer-record-is-empty': preferRecordIsEmpty,
  'prefer-stream-from-effect-drain': preferStreamFromEffectDrain,
  'prefer-string-match': preferStringMatch,
  'prefer-tagged-enum': preferTaggedEnum,
  'prefer-union-match-data-first': preferUnionMatchDataFirst,
  'redacted-secret-config': redactedSecretConfig,
  'require-child-process-extend-env': requireChildProcessExtendEnv,
  'require-child-process-force-kill': requireChildProcessForceKill,
  'require-child-process-stdin': requireChildProcessStdin,
  'require-service-of': requireServiceOf,
  'result-function-name': resultFunctionName,
  'service-binding-name': serviceBindingName,
  'single-service-module': singleServiceModule,
  'tagged-error-reason-union': taggedErrorReasonUnion,
};
