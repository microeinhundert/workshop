import { Array, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { returnedExpression, soleParameter } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that keeps the elements of an array a predicate accepts.
 */
const FILTERS = ['Array.filter'];

/**
 * The function that tests whether an array holds a value.
 */
const CONTAINS = ['Array.contains'];

/**
 * The callback of a filter call: its last argument, data-first (`Array.filter(xs, f)`) and data-last
 * (`Array.filter(f)`) alike, when it is an arrow function.
 */
const filterCallback = (node: ESTree.CallExpression): Option.Option<ESTree.ArrowFunctionExpression> => {
  return pipe(
    Option.liftPredicate(node.arguments, (args) => {
      return args.length === 1 || args.length === 2;
    }),
    Option.flatMap(Array.last),
    Option.filter((callback): callback is ESTree.ArrowFunctionExpression => {
      return callback.type === 'ArrowFunctionExpression';
    }),
  );
};

/**
 * Whether an expression is `!Array.contains(other, <parameter>)`, the element tested being the callback's parameter.
 */
const isNegatedContains = (references: References, expression: ESTree.Expression, parameter: string): boolean => {
  const negated = unwrapSyntax(expression);

  if (negated.type !== 'UnaryExpression' || negated.operator !== '!') {
    return false;
  }

  const call = unwrapSyntax(negated.argument);

  if (call.type !== 'CallExpression' || call.arguments.length !== 2 || !isReferenceTo(references, call.callee, CONTAINS)) {
    return false;
  }

  return Option.exists(Array.get(call.arguments, 1), (element) => {
    return element.type === 'Identifier' && element.name === parameter;
  });
};

/**
 * Whether the callback reads its parameter once, so the other array of its `Array.contains` does not depend on the
 * element.
 */
const readsParameterOnce = (context: Context, callback: ESTree.ArrowFunctionExpression, parameter: string): boolean => {
  return Array.some(context.sourceCode.getDeclaredVariables(callback), (variable) => {
    return variable.name === parameter && variable.references.length === 1;
  });
};

/**
 * Requires `Array.difference(xs, ys)` from `effect` for the elements of one array that another does not hold, instead
 * of `Array.filter` (data-first or data-last) whose callback only returns `!Array.contains(ys, element)` of its own
 * parameter, which restates the function by hand.
 */
export const preferArrayDifference = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, FILTERS)) {
          return;
        }

        const restated = Option.exists(filterCallback(node), (callback) => {
          return Option.exists(soleParameter(callback), (parameter) => {
            return Option.exists(returnedExpression(callback), (returned) => {
              return isNegatedContains(references, returned, parameter) && readsParameterOnce(context, callback, parameter);
            });
          });
        });

        if (!restated) {
          return;
        }

        context.report({
          messageId: 'arrayDifference',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Array.difference` for the elements of one array that another does not hold, not a filter on a negated `Array.contains`.',
    },
    messages: {
      arrayDifference: 'Take the elements of an array that another does not hold with `Array.difference(array, other)` (or `Array.difference(other)` in a pipe), not `Array.filter` with `!Array.contains(other, element)`.',
    },
    type: 'suggestion',
  },
});
