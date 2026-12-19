import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { noDiscardedFailureCause } from '../no-discarded-failure-cause.ts';
import { noDiscardedOptionMap } from '../no-discarded-option-map.ts';
import { noEffectFnPipeWrapper } from '../no-effect-fn-pipe-wrapper.ts';
import { noEffectFnPipe } from '../no-effect-fn-pipe.ts';
import { noEffectFnTypeAnnotation } from '../no-effect-fn-type-annotation.ts';
import { noEffectGenWrapper } from '../no-effect-gen-wrapper.ts';
import { noEncodedFailureCause } from '../no-encoded-failure-cause.ts';
import { noExpectedPromiseDefect } from '../no-expected-promise-defect.ts';
import { noManualEffectErrorTag } from '../no-manual-effect-error-tag.ts';
import { noManualTagComparison } from '../no-manual-tag-comparison.ts';
import { noManualTaggedConstruction } from '../no-manual-tagged-construction.ts';
import { noOptionInFilterMap } from '../no-option-in-filter-map.ts';
import { noPipeFlatMap } from '../no-pipe-flat-map.ts';
import { noReduceAccumulatorCopy } from '../no-reduce-accumulator-copy.ts';
import { noRedundantSuspend } from '../no-redundant-suspend.ts';
import { noResultMatchAfterEffectResult } from '../no-result-match-after-effect-result.ts';
import { noSwallowedConfigError } from '../no-swallowed-config-error.ts';
import { noSwallowedFileSystemError } from '../no-swallowed-file-system-error.ts';
import { noUnboundFailureMake } from '../no-unbound-failure-make.ts';
import { noUnreportedDefectCause } from '../no-unreported-defect-cause.ts';

/**
 * Rules that ban a form of Effect code: wrappers, discarded or swallowed failures and causes, and pipe forms the
 * playbook replaces. The bans of a call or a constructor are in `effect-ban-api-rules.ts`.
 */
export const effectBanFormRules: RuleTable = {
  'no-discarded-failure-cause': {
    level: 'error',
    rule: noDiscardedFailureCause,
  },
  'no-discarded-option-map': {
    level: 'error',
    rule: noDiscardedOptionMap,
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
  'no-encoded-failure-cause': {
    level: 'error',
    rule: noEncodedFailureCause,
  },
  'no-expected-promise-defect': {
    level: 'off',
    note: 'Enabled for tests below; source code, where `Effect.promise` is banned, wraps a Promise whose rejection is a defect with `Effect.tryPromise({ catch: Cause.die, try })` followed by `Effect.catch(Effect.failCause)`.',
    rule: noExpectedPromiseDefect,
  },
  'no-manual-effect-error-tag': {
    level: 'error',
    rule: noManualEffectErrorTag,
  },
  'no-manual-tag-comparison': {
    level: 'error',
    rule: noManualTagComparison,
  },
  'no-manual-tagged-construction': {
    level: 'error',
    rule: noManualTaggedConstruction,
  },
  'no-option-in-filter-map': {
    level: 'error',
    rule: noOptionInFilterMap,
  },
  'no-pipe-flat-map': {
    level: 'error',
    rule: noPipeFlatMap,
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
  'no-unreported-defect-cause': {
    level: 'error',
    rule: noUnreportedDefectCause,
  },
};
