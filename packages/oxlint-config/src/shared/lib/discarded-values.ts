import { Array, Function, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from './references.ts';

/**
 * A call that takes a finalizer, with the finalizer's argument position (negative counts from the end).
 */
type FinalizerPosition = readonly [callee: string, position: number];

/**
 * The calls that take a finalizer function, whose returned value is thrown away (`Effect.acquireRelease` may take
 * options after its release; `Effect.onExit` is piped or data-first).
 */
const FINALIZER_FUNCTIONS: readonly FinalizerPosition[] = [
  ['Effect.acquireRelease', 1],
  ['Effect.addFinalizer', 0],
  ['Effect.onExit', -1],
];

/**
 * The calls that take a finalizer effect, whose value is thrown away.
 */
const FINALIZER_EFFECTS: readonly FinalizerPosition[] = [['Effect.ensuring', -1]];

/**
 * Whether a node is the finalizer argument of a call of one of the given functions, at the position each takes it.
 */
const isFinalizerOf = (references: References, node: ESTree.Node, positions: readonly FinalizerPosition[]): boolean => {
  const call = node.parent;

  if (call?.type !== 'CallExpression') {
    return false;
  }

  return Array.some(positions, ([callee, position]) => {
    return call.arguments.at(position) === node && isReferenceTo(references, call.callee, [callee]);
  });
};

/**
 * The function a node is returned from: the arrow function whose expression body it is, or the function whose block it
 * is the `return` of.
 */
const returningFunction = (node: ESTree.Node): ESTree.Node | undefined => {
  const parent = node.parent;

  if (parent?.type === 'ArrowFunctionExpression' && parent.body === node) {
    return parent;
  }

  if (parent?.type !== 'ReturnStatement') {
    return undefined;
  }

  return parent.parent?.parent ?? undefined;
};

/**
 * Whether a node is the value a finalizer returns (a release, `addFinalizer`, `onExit`) or is (`ensuring`).
 */
export const isFinalizerValue = (references: References, node: ESTree.Node): boolean => {
  if (isFinalizerOf(references, node, FINALIZER_EFFECTS)) {
    return true;
  }

  const fn = returningFunction(node);

  return Predicate.isNotUndefined(fn) && isFinalizerOf(references, fn, FINALIZER_FUNCTIONS);
};

/**
 * Whether a node is an expression whose value nothing reads: `yield* effect;` as a statement, or the value a finalizer
 * (a release, `addFinalizer`, `onExit`, `ensuring`) returns.
 */
export const isDiscarded = (references: References, node: ESTree.Node): boolean => {
  if (isFinalizerValue(references, node)) {
    return true;
  }

  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.discriminator('type')('YieldExpression', (yielded) => {
        return yielded.parent?.type === 'ExpressionStatement';
      }),
      Match.discriminator('type')('ExpressionStatement', Function.constTrue),
      Match.orElse(Function.constFalse),
    );
  });
};
