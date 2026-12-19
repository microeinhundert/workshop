import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { noAwaitedStreamCancel } from '../no-awaited-stream-cancel.ts';
import { noBareLayerProvide } from '../no-bare-layer-provide.ts';
import { noByteArithmetic } from '../no-byte-arithmetic.ts';
import { noDiscardedFailureCause } from '../no-discarded-failure-cause.ts';
import { noDiscardedOptionMap } from '../no-discarded-option-map.ts';
import { noDurationString } from '../no-duration-string.ts';
import { noEffectFnPipeWrapper } from '../no-effect-fn-pipe-wrapper.ts';
import { noEffectFnPipe } from '../no-effect-fn-pipe.ts';
import { noEffectFnTypeAnnotation } from '../no-effect-fn-type-annotation.ts';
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
import { noManualSemaphorePermits } from '../no-manual-semaphore-permits.ts';
import { noManualTagComparison } from '../no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from '../no-manual-tagged-construction.ts';
import { noModuleScopeRun } from '../no-module-scope-run.ts';
import { noNumberConstructor } from '../no-number-constructor.ts';
import { noOptionInFilterMap } from '../no-option-in-filter-map.ts';
import { noPipeFlatMap } from '../no-pipe-flat-map.ts';
import { noRawChildProcessSpawn } from '../no-raw-child-process-spawn.ts';
import { noRawGitCommand } from '../no-raw-git-command.ts';
import { noReduceAccumulatorCopy } from '../no-reduce-accumulator-copy.ts';
import { noRedundantSuspend } from '../no-redundant-suspend.ts';
import { noResultMatchAfterEffectResult } from '../no-result-match-after-effect-result.ts';
import { noSensitiveLogAnnotations } from '../no-sensitive-log-annotations.ts';
import { noServiceConstructorImports } from '../no-service-constructor-imports.ts';
import { noSilentCommandFailure } from '../no-silent-command-failure.ts';
import { noSqlTransaction } from '../no-sql-transaction.ts';
import { noStructAssignExtraArgument } from '../no-struct-assign-extra-argument.ts';
import { noSwallowedConfigError } from '../no-swallowed-config-error.ts';
import { noSwallowedFileSystemError } from '../no-swallowed-file-system-error.ts';
import { noUnboundFailureMake } from '../no-unbound-failure-make.ts';
import { noUncheckedDynamicRegexp } from '../no-unchecked-dynamic-regexp.ts';
import { noUnitNamedSpanConstant } from '../no-unit-named-span-constant.ts';
import { noUnreportedDefectCause } from '../no-unreported-defect-cause.ts';
import { noUnsafeEffectApis } from '../no-unsafe-effect-apis.ts';
import { noUntypedOptionNoneFallback } from '../no-untyped-option-none-fallback.ts';
import { noUrlConstructor } from '../no-url-constructor.ts';

/**
 * Rules that ban an Effect form: the calls, wrappers and shapes the playbook replaces.
 */
export const effectBanRules: RuleTable = {
  'no-awaited-stream-cancel': {
    level: 'error',
    rule: noAwaitedStreamCancel,
  },
  'no-bare-layer-provide': {
    level: 'error',
    rule: noBareLayerProvide,
  },
  'no-byte-arithmetic': {
    level: 'error',
    rule: noByteArithmetic,
  },
  'no-discarded-failure-cause': {
    level: 'error',
    rule: noDiscardedFailureCause,
  },
  'no-discarded-option-map': {
    level: 'error',
    rule: noDiscardedOptionMap,
  },
  'no-duration-string': {
    level: 'error',
    rule: noDurationString,
  },
  'no-effect-fn-pipe': {
    level: 'error',
    rule: noEffectFnPipe,
  },
  'no-effect-fn-pipe-wrapper': {
    level: 'error',
    rule: noEffectFnPipeWrapper,
  },
  'no-effect-fn-type-annotation': {
    level: 'error',
    rule: noEffectFnTypeAnnotation,
  },
  'no-effect-gen-wrapper': {
    level: 'error',
    rule: noEffectGenWrapper,
  },
  'no-effect-number-globals': {
    level: 'error',
    rule: noEffectNumberGlobals,
  },
  'no-effect-promise': {
    level: 'error',
    rule: noEffectPromise,
  },
  'no-encoded-failure-cause': {
    level: 'error',
    rule: noEncodedFailureCause,
  },
  'no-expected-promise-defect': {
    level: 'off',
    note: 'Enabled for tests below; source code, where `Effect.promise` is banned, wraps a Promise whose rejection is a defect with `Effect.tryPromise({ catch: Cause.die, try })` followed by `Effect.catch(Effect.failCause)`.',
    rule: noExpectedPromiseDefect,
  },
  'no-fork-in-layer': {
    level: 'error',
    rule: noForkInLayer,
  },
  'no-ignored-timeout-option': {
    level: 'error',
    rule: noIgnoredTimeoutOption,
  },
  'no-immediate-data-last-call': {
    level: 'error',
    rule: noImmediateDataLastCall,
  },
  'no-inline-codec': {
    level: 'error',
    rule: noInlineCodec,
  },
  'no-interpolated-json': {
    level: 'error',
    rule: noInterpolatedJson,
  },
  'no-manual-effect-error-tag': {
    level: 'error',
    rule: noManualEffectErrorTag,
  },
  'no-manual-semaphore-permits': {
    level: 'off',
    note: 'Enabled for source below; a test may take a permit by hand to hold a semaphore while it checks a waiter.',
    rule: noManualSemaphorePermits,
  },
  'no-manual-tag-comparison': {
    level: 'error',
    rule: noManualTagComparison,
  },
  'no-manual-tagged-construction': {
    level: 'error',
    rule: noManualTaggedConstruction,
  },
  'no-module-scope-run': {
    level: 'off',
    note: 'Enabled for tests below; an entry point or a configuration module runs its effect as it loads.',
    rule: noModuleScopeRun,
  },
  'no-number-constructor': {
    level: 'error',
    rule: noNumberConstructor,
  },
  'no-option-in-filter-map': {
    level: 'error',
    rule: noOptionInFilterMap,
  },
  'no-pipe-flat-map': {
    level: 'error',
    rule: noPipeFlatMap,
  },
  'no-raw-child-process-spawn': {
    level: 'error',
    rule: noRawChildProcessSpawn,
  },
  'no-raw-git-command': {
    level: 'error',
    rule: noRawGitCommand,
  },
  'no-reduce-accumulator-copy': {
    level: 'error',
    rule: noReduceAccumulatorCopy,
  },
  'no-redundant-suspend': {
    level: 'error',
    rule: noRedundantSuspend,
  },
  'no-result-match-after-effect-result': {
    level: 'error',
    rule: noResultMatchAfterEffectResult,
  },
  'no-sensitive-log-annotations': {
    level: 'error',
    rule: noSensitiveLogAnnotations,
  },
  'no-service-constructor-imports': {
    level: 'error',
    rule: noServiceConstructorImports,
  },
  'no-silent-command-failure': {
    level: 'off',
    note: 'A package enables it where its rule applies: an application that runs as a Worker.',
    rule: noSilentCommandFailure,
  },
  'no-sql-transaction': {
    level: 'off',
    note: "Enabled for source below; the tests' SQLite stand-in for the database implements `atomically` with a transaction.",
    rule: noSqlTransaction,
  },
  'no-struct-assign-extra-argument': {
    level: 'error',
    rule: noStructAssignExtraArgument,
  },
  'no-swallowed-config-error': {
    level: 'error',
    rule: noSwallowedConfigError,
  },
  'no-swallowed-file-system-error': {
    level: 'error',
    rule: noSwallowedFileSystemError,
  },
  'no-unbound-failure-make': {
    level: 'error',
    rule: noUnboundFailureMake,
  },
  'no-unchecked-dynamic-regexp': {
    level: 'off',
    note: 'Enabled for source below; a test builds a pattern from its own data, and a bad one fails the test, not a user.',
    rule: noUncheckedDynamicRegexp,
  },
  'no-unit-named-span-constant': {
    level: 'error',
    rule: noUnitNamedSpanConstant,
  },
  'no-unreported-defect-cause': {
    level: 'error',
    rule: noUnreportedDefectCause,
  },
  'no-unsafe-effect-apis': {
    level: [
      'error',
      {
        allow: ['ByteSize.toNumberUnsafe'],
      },
    ],
    note: 'A byte size becomes a number of bytes for an API that takes one (`house/no-byte-arithmetic`); the conversion throws only above `Number.MAX_SAFE_INTEGER` bytes (8 PiB), which a size constant or a size bounded with `ByteSize.min` never reaches. A size read from outside goes through `ByteSize.toNumber`, an `Option`.',
    rule: noUnsafeEffectApis,
  },
  'no-untyped-option-none-fallback': {
    level: 'error',
    rule: noUntypedOptionNoneFallback,
  },
  'no-url-constructor': {
    level: 'error',
    rule: noUrlConstructor,
  },
};
