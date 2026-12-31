import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { preferArrayCartesian } from '../prefer-array-cartesian.ts';
import { preferArrayDifference } from '../prefer-array-difference.ts';
import { preferArraySeparate } from '../prefer-array-separate.ts';
import { preferArraySortWith } from '../prefer-array-sort-with.ts';
import { preferConstructorCallback } from '../prefer-constructor-callback.ts';
import { preferContainsWith } from '../prefer-contains-with.ts';
import { preferEffectDelay } from '../prefer-effect-delay.ts';
import { preferEffectFindFirstFilter } from '../prefer-effect-find-first-filter.ts';
import { preferEffectIsSuccess } from '../prefer-effect-is-success.ts';
import { preferEffectMatch } from '../prefer-effect-match.ts';
import { preferFilterFromPredicate } from '../prefer-filter-from-predicate.ts';
import { preferFlatMapNullish } from '../prefer-flat-map-nullish.ts';
import { preferFromOptionOnNone } from '../prefer-from-option-on-none.ts';
import { preferJsonGuard } from '../prefer-json-guard.ts';
import { preferLiftThrowable } from '../prefer-lift-throwable.ts';
import { preferLookupTable } from '../prefer-lookup-table.ts';
import { preferMatchStatus } from '../prefer-match-status.ts';
import { preferMutableRefStep } from '../prefer-mutable-ref-step.ts';
import { preferNumberStep } from '../prefer-number-step.ts';
import { preferPipe } from '../prefer-pipe.ts';
import { preferRecordIsEmpty } from '../prefer-record-is-empty.ts';
import { preferReplicateEffect } from '../prefer-replicate-effect.ts';
import { preferRunBoundedProcess } from '../prefer-run-bounded-process.ts';
import { preferSchemaJsonObject } from '../prefer-schema-json-object.ts';
import { preferStreamFromEffectDrain } from '../prefer-stream-from-effect-drain.ts';
import { preferStringMatch } from '../prefer-string-match.ts';
import { preferStringReplaceAll } from '../prefer-string-replace-all.ts';
import { preferTaggedEnum } from '../prefer-tagged-enum.ts';
import { preferTapCause } from '../prefer-tap-cause.ts';
import { preferTypedJsonDecoder } from '../prefer-typed-json-decoder.ts';
import { preferUnionMatchDataFirst } from '../prefer-union-match-data-first.ts';

/**
 * Rules that prefer an Effect combinator or module to a hand-written form.
 */
export const effectPreferRules: RuleTable = {
  'prefer-array-cartesian': {
    level: 'error',
    rule: preferArrayCartesian,
  },
  'prefer-array-difference': {
    level: 'error',
    rule: preferArrayDifference,
  },
  'prefer-array-separate': {
    level: 'error',
    rule: preferArraySeparate,
  },
  'prefer-array-sort-with': {
    level: 'error',
    rule: preferArraySortWith,
  },
  'prefer-constructor-callback': {
    level: 'error',
    rule: preferConstructorCallback,
  },
  'prefer-contains-with': {
    level: 'error',
    rule: preferContainsWith,
  },
  'prefer-effect-delay': {
    level: 'error',
    rule: preferEffectDelay,
  },
  'prefer-effect-find-first-filter': {
    level: 'error',
    rule: preferEffectFindFirstFilter,
  },
  'prefer-effect-is-success': {
    level: 'error',
    rule: preferEffectIsSuccess,
  },
  'prefer-effect-match': {
    level: 'error',
    rule: preferEffectMatch,
  },
  'prefer-filter-from-predicate': {
    level: 'error',
    rule: preferFilterFromPredicate,
  },
  'prefer-flat-map-nullish': {
    level: 'error',
    rule: preferFlatMapNullish,
  },
  'prefer-from-option-on-none': {
    level: 'error',
    rule: preferFromOptionOnNone,
  },
  'prefer-json-guard': {
    level: 'error',
    rule: preferJsonGuard,
  },
  'prefer-lift-throwable': {
    level: 'error',
    rule: preferLiftThrowable,
  },
  'prefer-lookup-table': {
    level: 'error',
    rule: preferLookupTable,
  },
  'prefer-match-status': {
    level: 'error',
    rule: preferMatchStatus,
  },
  'prefer-mutable-ref-step': {
    level: 'error',
    rule: preferMutableRefStep,
  },
  'prefer-number-step': {
    level: 'error',
    rule: preferNumberStep,
  },
  'prefer-pipe': {
    level: 'error',
    rule: preferPipe,
  },
  'prefer-record-is-empty': {
    level: 'error',
    rule: preferRecordIsEmpty,
  },
  'prefer-replicate-effect': {
    level: 'error',
    rule: preferReplicateEffect,
  },
  'prefer-run-bounded-process': {
    level: 'error',
    rule: preferRunBoundedProcess,
  },
  'prefer-schema-json-object': {
    level: 'error',
    rule: preferSchemaJsonObject,
  },
  'prefer-stream-from-effect-drain': {
    level: 'error',
    rule: preferStreamFromEffectDrain,
  },
  'prefer-string-match': {
    level: 'error',
    rule: preferStringMatch,
  },
  'prefer-string-replace-all': {
    level: 'error',
    rule: preferStringReplaceAll,
  },
  'prefer-tagged-enum': {
    level: 'error',
    rule: preferTaggedEnum,
  },
  'prefer-tap-cause': {
    level: 'error',
    rule: preferTapCause,
  },
  'prefer-typed-json-decoder': {
    level: 'error',
    rule: preferTypedJsonDecoder,
  },
  'prefer-union-match-data-first': {
    level: 'error',
    rule: preferUnionMatchDataFirst,
  },
};
