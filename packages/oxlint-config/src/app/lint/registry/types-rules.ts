import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { dictionaryTypeAlias } from '../dictionary-type-alias.ts';
import { memberDocOnMember } from '../member-doc-on-member.ts';
import { noAsConst } from '../no-as-const.ts';
import { noChainedTypeAssertions } from '../no-chained-type-assertions.ts';
import { noHiddenGuard } from '../no-hidden-guard.ts';
import { noInlineExtract } from '../no-inline-extract.ts';
import { noInlineParameterTypes } from '../no-inline-parameter-types.ts';
import { noKnownValueWidening } from '../no-known-value-widening.ts';
import { noObjectParameters } from '../no-object-parameters.ts';
import { noOptionalUndefined } from '../no-optional-undefined.ts';
import { noRenameAlias } from '../no-rename-alias.ts';
import { noReturnType } from '../no-return-type.ts';
import { noRuntimeTypeof } from '../no-runtime-typeof.ts';
import { noSatisfiesWithoutAsConst } from '../no-satisfies-without-as-const.ts';
import { noForbiddenTermInSymbolNames } from '../no-shape-in-symbol-names.ts';
import { noUnknownAssertionType } from '../no-unknown-assertion-type.ts';
import { noUnknownParameters } from '../no-unknown-parameters.ts';
import { noUnknownReturns } from '../no-unknown-returns.ts';
import { noUnknownTypeAliases } from '../no-unknown-type-aliases.ts';
import { noUnsafeDictionaryType } from '../no-unsafe-dictionary-type.ts';
import { readonlyTypes } from '../readonly-types.ts';
import { requireBrandedIds } from '../require-branded-ids.ts';
import { requireSafetyCommentForTypeAssertion } from '../require-safety-comment-for-type-assertion.ts';

/**
 * Rules on types, assertions, parameters and the shape of declarations.
 */
export const typesRules: RuleTable = {
  'dictionary-type-alias': {
    level: 'error',
    rule: dictionaryTypeAlias,
  },
  'member-doc-on-member': {
    level: 'error',
    rule: memberDocOnMember,
  },
  'no-as-const': {
    level: 'error',
    rule: noAsConst,
  },
  'no-chained-type-assertions': {
    level: 'error',
    rule: noChainedTypeAssertions,
  },
  'no-hidden-guard': {
    level: 'error',
    rule: noHiddenGuard,
  },
  'no-inline-extract': {
    level: 'error',
    rule: noInlineExtract,
  },
  'no-inline-parameter-types': {
    level: 'error',
    rule: noInlineParameterTypes,
  },
  'no-known-value-widening': {
    level: 'error',
    rule: noKnownValueWidening,
  },
  'no-object-parameters': {
    level: 'error',
    rule: noObjectParameters,
  },
  'no-optional-undefined': {
    level: 'error',
    rule: noOptionalUndefined,
  },
  'no-rename-alias': {
    level: 'error',
    rule: noRenameAlias,
  },
  'no-return-type': {
    level: 'error',
    rule: noReturnType,
  },
  'no-runtime-typeof': {
    level: 'error',
    rule: noRuntimeTypeof,
  },
  'no-satisfies-without-as-const': {
    level: 'error',
    rule: noSatisfiesWithoutAsConst,
  },
  'no-shape-in-symbol-names': {
    level: 'error',
    rule: noForbiddenTermInSymbolNames,
  },
  'no-unknown-assertion-type': {
    level: 'error',
    rule: noUnknownAssertionType,
  },
  'no-unknown-parameters': {
    level: 'error',
    rule: noUnknownParameters,
  },
  'no-unknown-returns': {
    level: 'error',
    rule: noUnknownReturns,
  },
  'no-unknown-type-aliases': {
    level: 'error',
    rule: noUnknownTypeAliases,
  },
  'no-unsafe-dictionary-type': {
    level: 'error',
    rule: noUnsafeDictionaryType,
  },
  'readonly-types': {
    level: 'error',
    rule: readonlyTypes,
  },
  'require-branded-ids': {
    level: 'error',
    rule: requireBrandedIds,
  },
  'require-safety-comment-for-type-assertion': {
    level: 'error',
    rule: requireSafetyCommentForTypeAssertion,
  },
};
