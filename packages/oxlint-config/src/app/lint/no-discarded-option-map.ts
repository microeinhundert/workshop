import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isPipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The expressions whose values a statement throws away: the statement's own expression, looked through `void`,
 * `await`, an optional chain, parentheses and the TypeScript wrappers, and every expression of a sequence.
 */
const discardedExpressions = (expression: ESTree.Expression): readonly ESTree.Expression[] => {
  return Match.value(expression).pipe(
    Match.withReturnType<readonly ESTree.Expression[]>(),
    Match.when(
      {
        operator: 'void',
        type: 'UnaryExpression',
      },
      ({ argument }) => {
        return discardedExpressions(argument);
      },
    ),
    Match.discriminator('type')('AwaitExpression', ({ argument }) => {
      return discardedExpressions(argument);
    }),
    Match.discriminator('type')('ChainExpression', 'ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', (wrapper) => {
      return discardedExpressions(wrapper.expression);
    }),
    Match.discriminator('type')('SequenceExpression', ({ expressions }) => {
      return Array.flatMap(expressions, discardedExpressions);
    }),
    Match.orElse((discarded) => {
      return [discarded];
    }),
  );
};

/**
 * Whether a node calls `Option.map`.
 */
const isOptionMap = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, ['Option.map']);
};

/**
 * Whether a call is a pipe whose last step is `Option.map`.
 */
const isPipeIntoOptionMap = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    isPipeCall(references, call) &&
    Option.exists(Array.last(call.arguments), (step) => {
      return isOptionMap(references, step);
    })
  );
};

/**
 * Whether a call derives its value with `Option.map`: the call itself, or a pipe whose last step it is.
 */
const endsInOptionMap = (references: References, call: ESTree.CallExpression): boolean => {
  return isOptionMap(references, call) || isPipeIntoOptionMap(references, call);
};

/**
 * Bans `Option.map` whose result is thrown away, also behind `void`, `await`, an optional
 * chain or a sequence, and as the last step of a pipe. `map` derives a value; running an
 * effect on a present value is what `Option.match` with `onNone: Function.constVoid` states.
 */
export const noDiscardedOptionMap = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ExpressionStatement: (node) => {
        pipe(
          discardedExpressions(node.expression),
          Array.filter(isNodeOfType('CallExpression')),
          Array.filter((call) => {
            return endsInOptionMap(references, call);
          }),
          Array.forEach((call) => {
            context.report({
              messageId: 'discardedOptionMap',
              node: call,
            });
          }),
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow discarding the result of Option.map; run effects on a present value with Option.match.',
    },
    messages: {
      discardedOptionMap: '`Option.map` derives a value, and this one is thrown away. To run a callback on a present value write `Option.match(option, { onNone: Function.constVoid, onSome })`.',
    },
    type: 'problem',
  },
});
