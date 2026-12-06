import { dictionaryTypeAlias } from '../dictionary-type-alias.ts';
import { memberDocOnMember } from '../member-doc-on-member.ts';
import { noAsConst } from '../no-as-const.ts';
import { noChainedTypeAssertions } from '../no-chained-type-assertions.ts';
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
export const typesRules = {
  'dictionary-type-alias': dictionaryTypeAlias,
  'member-doc-on-member': memberDocOnMember,
  'no-as-const': noAsConst,
  'no-chained-type-assertions': noChainedTypeAssertions,
  'no-inline-parameter-types': noInlineParameterTypes,
  'no-known-value-widening': noKnownValueWidening,
  'no-object-parameters': noObjectParameters,
  'no-optional-undefined': noOptionalUndefined,
  'no-rename-alias': noRenameAlias,
  'no-return-type': noReturnType,
  'no-runtime-typeof': noRuntimeTypeof,
  'no-satisfies-without-as-const': noSatisfiesWithoutAsConst,
  'no-shape-in-symbol-names': noForbiddenTermInSymbolNames,
  'no-unknown-assertion-type': noUnknownAssertionType,
  'no-unknown-parameters': noUnknownParameters,
  'no-unknown-returns': noUnknownReturns,
  'no-unknown-type-aliases': noUnknownTypeAliases,
  'no-unsafe-dictionary-type': noUnsafeDictionaryType,
  'readonly-types': readonlyTypes,
  'require-branded-ids': requireBrandedIds,
  'require-safety-comment-for-type-assertion': requireSafetyCommentForTypeAssertion,
};
