import { Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isQualifiedMember } from './qualified-member.ts';

/**
 * The `Context.Service<…>()` call a service class definition starts with, when a call completes one
 * (`Context.Service<Self, Shape>()('id')`).
 */
export const serviceTypeCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  const { callee } = call;

  if (callee.type !== 'CallExpression' || !isQualifiedMember(callee.callee, ['Context.Service'])) {
    return Option.none();
  }

  return Option.some(callee);
};

/**
 * Whether a class extends a `Context.Service<…>()('id')` call, so it is a service definition.
 */
export const isServiceClass = (node: ESTree.Class): boolean => {
  return node.superClass?.type === 'CallExpression' && Option.isSome(serviceTypeCall(node.superClass));
};
