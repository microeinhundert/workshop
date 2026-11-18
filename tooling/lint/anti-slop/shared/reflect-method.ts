import { Array, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { resolveVariable } from './scope.ts';

/**
 * Whether an expression is the global `Reflect` object rather than a local binding of that name.
 */
const isGlobalReflect = (sourceCode: SourceCode, expression: ESTree.Expression): boolean => {
  if (expression.type !== 'Identifier' || expression.name !== 'Reflect') {
    return false;
  }

  if (sourceCode.isGlobalReference(expression)) {
    return true;
  }

  return !Option.exists(resolveVariable(sourceCode, expression), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });
};

/**
 * Whether a call target names one method of the global `Reflect` object, as `Reflect.name` or `Reflect['name']`.
 */
export const isGlobalReflectMethodCall = (sourceCode: SourceCode, callee: ESTree.Expression, methodName: string): boolean => {
  if (callee.type !== 'MemberExpression' || !isGlobalReflect(sourceCode, callee.object)) {
    return false;
  }

  return isMemberNamed(callee, methodName);
};
