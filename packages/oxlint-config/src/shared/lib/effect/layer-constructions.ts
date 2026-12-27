import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../node-ancestors.ts';
import { isNodeOfType } from '../node-types.ts';
import { isReferenceStartingWith, type References } from '../references.ts';
import { isPipeCall } from './pipe-calls.ts';

/**
 * Whether a node is a call of a function of `Layer`, such as `Layer.effectDiscard(…)`.
 */
const isLayerCall = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceStartingWith(references, node.callee, 'Layer.');
};

/**
 * Whether a node reads a function of `Layer` or calls one, as a step of a pipe does: `Layer.effectDiscard` or
 * `Layer.effect(Tag)`.
 */
const isLayerStep = (references: References, node: ESTree.Node): boolean => {
  return isReferenceStartingWith(references, node, 'Layer.') || isLayerCall(references, node);
};

/**
 * Whether a node is a pipe with a `Layer` step, as `Effect.forkScoped(work).pipe(Layer.effectDiscard)` is.
 */
const isPipeIntoLayer = (references: References, node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return isPipeCall(references, call);
    }),
    Option.exists((call) => {
      return Array.some(call.arguments, (argument) => {
        return isLayerStep(references, argument);
      });
    }),
  );
};

/**
 * Whether a node is a call that constructs a layer: `Layer.effectDiscard(…)`, or a pipe with a `Layer` step.
 */
const isLayerConstruction = (references: References, node: ESTree.Node): boolean => {
  return isLayerCall(references, node) || isPipeIntoLayer(references, node);
};

/**
 * Whether a node is inside the construction of a layer.
 */
export const isInLayer = (references: References, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return isLayerConstruction(references, ancestor);
  });
};

/**
 * The nodes around a node inside the innermost layer construction it is in, innermost first; all of them where it is in
 * none.
 */
export const ancestorsInLayer = (references: References, node: ESTree.Node): readonly ESTree.Node[] => {
  return Array.takeWhile(ancestorsBelowProgram(node), (ancestor) => {
    return !isLayerConstruction(references, ancestor);
  });
};
