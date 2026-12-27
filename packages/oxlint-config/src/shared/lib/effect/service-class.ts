import { Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from '../references.ts';

/**
 * The `Context.Service<…>()` call a service class definition starts with, when a call completes one
 * (`Context.Service<Self, Shape>()('id')`).
 */
export const serviceTypeCall = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  const { callee } = call;

  if (callee.type !== 'CallExpression' || !isReferenceTo(references, callee.callee, ['Context.Service'])) {
    return Option.none();
  }

  return Option.some(callee);
};

/**
 * Whether a class extends a `Context.Service<…>()('id')` call, so it is a service definition.
 */
export const isServiceClass = (references: References, node: ESTree.Class): boolean => {
  return node.superClass?.type === 'CallExpression' && Option.isSome(serviceTypeCall(references, node.superClass));
};
