import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';

/**
 * The index of the argument of `Effect.fn` or `Effect.fnUntraced` that holds its body: the second after an options
 * object (`Effect.fn({ self }, function* …)`), else the first.
 */
export const bodyIndex = (call: ESTree.CallExpression): number => {
  if (Option.exists(Array.head(call.arguments), isNodeOfType('ObjectExpression'))) {
    return 1;
  }

  return 0;
};

/**
 * The constructors of `Effect` that build a function returning an effect, by their qualified names.
 */
export const EFFECT_FN_CONSTRUCTORS: readonly string[] = ['Effect.fn', 'Effect.fnUntraced', 'Effect.fnUntracedEager'];

/**
 * Whether a node is `Effect.fn('name')`, the call that takes the span name and returns the constructor.
 */
const isNamedConstructor = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, EFFECT_FN_CONSTRUCTORS);
};

/**
 * Whether a node is a function built by one of {@link EFFECT_FN_CONSTRUCTORS}, with or without a span name:
 * `Effect.fnUntraced(function* …)`, `Effect.fn(function* …)` or `Effect.fn('name')(function* …)`.
 */
export const isEffectFnCall = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, node.callee, EFFECT_FN_CONSTRUCTORS) || isNamedConstructor(references, node.callee);
};
