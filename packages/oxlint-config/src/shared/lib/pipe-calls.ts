import type { Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * Whether a callee is the member `value.pipe`.
 */
const isPipeMethod: Predicate.Predicate<ESTree.CallExpression['callee']> = (callee) => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe');
};

/**
 * Whether a call is `pipe(…)` (or `Function.pipe(…)`) or `value.pipe(…)`; the references must cover `effect`.
 */
export const isPipeCall = (references: References, { callee }: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, callee, ['pipe', 'Function.pipe']) || isPipeMethod(callee);
};
