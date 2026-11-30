import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * The function that starts a pipeline: `pipe(source, step, …)`.
 */
const PIPE = ['pipe'];

/**
 * A pipeline: the stream it starts from and its steps.
 */
export interface Pipeline {
  readonly source: ESTree.Node;
  readonly steps: readonly ESTree.Argument[];
}

/**
 * The steps of a pipeline call and the stream it starts from: `source.pipe(step, …)` or `pipe(source, step, …)`; none
 * for any other call.
 */
export const pipeline = (references: References, call: ESTree.CallExpression): Option.Option<Pipeline> => {
  if (call.callee.type === 'MemberExpression' && Option.contains(memberName(call.callee), 'pipe')) {
    return Option.some({
      source: call.callee.object,
      steps: call.arguments,
    });
  }

  if (!isReferenceTo(references, call.callee, PIPE)) {
    return Option.none();
  }

  return Option.map(Array.head(call.arguments), (source) => {
    return {
      source,
      steps: Array.drop(call.arguments, 1),
    };
  });
};

/**
 * Whether a node is a call.
 */
export const isCall = (node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression';
};
