import { Array, Boolean, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether a node is a call of `Stream.fromEffect`, the stream of one effect's result.
 */
const isFromEffectCall = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  return call.type === 'CallExpression' && isReferenceTo(references, call.callee, ['Stream.fromEffect']);
};

/**
 * Whether a call pipes a `Stream.fromEffect(effect)` first through `Stream.drain`, as `value.pipe(Stream.drain, …)` or
 * `pipe(value, Stream.drain, …)`.
 */
const isDrainingPipe = (references: References, node: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, node), ({ steps, value }) => {
    if (!isFromEffectCall(references, value)) {
      return false;
    }

    return Option.exists(Array.head(steps), (step) => {
      return isReferenceTo(references, unwrapSyntax(step), ['Stream.drain']);
    });
  });
};

/**
 * Whether a call is `Stream.drain(Stream.fromEffect(effect))`.
 */
const isDrainCall = (references: References, node: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(references, unwrapSyntax(node.callee), ['Stream.drain']) &&
    Option.exists(Array.head(node.arguments), (argument) => {
      return isFromEffectCall(references, argument);
    })
  );
};

/**
 * Requires `Stream.fromEffectDrain(effect)`, which runs the effect and emits no elements, instead of `Stream.drain`
 * applied to `Stream.fromEffect(effect)`: `Stream.fromEffect(effect).pipe(Stream.drain)`,
 * `pipe(Stream.fromEffect(effect), Stream.drain)` and `Stream.drain(Stream.fromEffect(effect))`, which build a stream
 * of one element only to discard it. Only `Stream.drain` directly after the source counts.
 */
export const preferStreamFromEffectDrain = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const drainsSource = Boolean.some([isDrainCall(references, node), isDrainingPipe(references, node)]);

        if (!drainsSource) {
          return;
        }

        context.report({
          messageId: 'fromEffectDrain',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Stream.fromEffectDrain(effect)` instead of `Stream.drain` applied to `Stream.fromEffect(effect)`.',
    },
    messages: {
      fromEffectDrain: 'Write `Stream.fromEffectDrain(effect)`, which runs the effect and emits no elements, not `Stream.drain` applied to `Stream.fromEffect(effect)`.',
    },
    type: 'suggestion',
  },
});
