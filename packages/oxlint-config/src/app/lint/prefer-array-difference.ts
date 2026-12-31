import { Array, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { soleParameter } from '../../shared/lib/sole-parameters.ts';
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
 * The function that tests whether an element of an array satisfies a predicate.
 */
const SOME = ['Array.some'];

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
 * The call a negation applies to: `Array.contains(other, x)` of `!Array.contains(other, x)`.
 */
const negatedCall = (expression: ESTree.Expression): Option.Option<ESTree.CallExpression> => {
  const negated = unwrapSyntax(expression);

  if (negated.type !== 'UnaryExpression' || negated.operator !== '!') {
    return Option.none();
  }

  return Option.liftPredicate(unwrapSyntax(negated.argument), (call): call is ESTree.CallExpression => {
    return call.type === 'CallExpression' && call.arguments.length === 2;
  });
};

/**
 * Whether an argument is the identifier of a name.
 */
const isNamed = (argument: ESTree.Argument | undefined, name: string): argument is ESTree.IdentifierReference => {
  return argument?.type === 'Identifier' && argument.name === name;
};

/**
 * Whether an expression is `!Array.contains(other, <parameter>)`, the element tested being the callback's parameter.
 */
const isNegatedContains = (references: References, expression: ESTree.Expression, parameter: string): boolean => {
  return Option.exists(negatedCall(expression), (call) => {
    return isReferenceTo(references, call.callee, CONTAINS) && isNamed(call.arguments[1], parameter);
  });
};

/**
 * Whether a call has two arguments, the first named `first` and the second `second`.
 */
const callsWith = (call: ESTree.CallExpression, first: string, second: string): boolean => {
  if (!Predicate.isTupleOf(call.arguments, 2)) {
    return false;
  }

  return isNamed(call.arguments[0], first) && isNamed(call.arguments[1], second);
};

/**
 * Whether a function compares its only parameter with the element tested: it returns a call of two arguments, the
 * element first and its own parameter second, as `(other) => same(element, other)`.
 */
const comparesElementFirst = (callback: ESTree.Argument | undefined, element: string): boolean => {
  if (callback?.type !== 'ArrowFunctionExpression' && callback?.type !== 'FunctionExpression') {
    return false;
  }

  return Option.exists(Array.head(callback.params), (parameter) => {
    if (parameter.type !== 'Identifier' || !Predicate.isTupleOf(callback.params, 1)) {
      return false;
    }

    return Option.exists(returnedExpression(callback), (returned) => {
      const call = unwrapSyntax(returned);

      return call.type === 'CallExpression' && callsWith(call, element, parameter.name);
    });
  });
};

/**
 * Whether an expression is `!Array.some(other, (y) => same(<parameter>, y))`,
 * the custom equivalence `Array.differenceWith` takes.
 */
const isNegatedEquivalenceSome = (references: References, expression: ESTree.Expression, parameter: string): boolean => {
  return Option.exists(negatedCall(expression), (call) => {
    return isReferenceTo(references, call.callee, SOME) && comparesElementFirst(call.arguments[1], parameter);
  });
};

/**
 * Whether the callback reads its parameter once, so the other
 * array of its `Array.contains` does not depend on the element.
 */
const readsParameterOnce = (context: Context, callback: ESTree.ArrowFunctionExpression, parameter: string): boolean => {
  return Array.some(context.sourceCode.getDeclaredVariables(callback), (variable) => {
    return variable.name === parameter && variable.references.length === 1;
  });
};

/**
 * The message a filter call earns.
 */
type Restatement = 'arrayDifference' | 'arrayDifferenceWith';

/**
 * The message a returned expression earns for the callback's parameter: `arrayDifference` for
 * `!Array.contains(ys, element)`, `arrayDifferenceWith` for `!Array.some(ys, (y) => same(element, y))`.
 */
const restatementOf = (references: References, returned: ESTree.Expression, parameter: string): Option.Option<Restatement> => {
  if (isNegatedContains(references, returned, parameter)) {
    return Option.some<Restatement>('arrayDifference');
  }

  if (isNegatedEquivalenceSome(references, returned, parameter)) {
    return Option.some<Restatement>('arrayDifferenceWith');
  }

  return Option.none();
};

/**
 * The message a filter call earns; none for a callback that restates neither.
 */
const restatement = (context: Context, references: References, node: ESTree.CallExpression): Option.Option<Restatement> => {
  return Option.gen(function* () {
    const callback = yield* filterCallback(node);
    const parameter = yield* soleParameter(callback);
    const returned = yield* returnedExpression(callback);

    if (!readsParameterOnce(context, callback, parameter)) {
      return yield* Option.none<Restatement>();
    }

    return yield* restatementOf(references, returned, parameter);
  });
};

/**
 * Requires `Array.difference(xs, ys)` from `effect` for the elements of one array that another does not hold, instead
 * of `Array.filter` (data-first or data-last) whose callback only returns `!Array.contains(ys, element)` of its own
 * parameter, which restates the function by hand. A callback that returns `!Array.some(ys, (y) => same(element, y))`
 * restates `Array.differenceWith(same)(xs, ys)` the same way.
 */
export const preferArrayDifference = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, FILTERS)) {
          return;
        }

        const messageId = restatement(context, references, node);

        if (Option.isNone(messageId)) {
          return;
        }

        context.report({
          messageId: messageId.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Array.difference` for the elements of one array that another does not hold, not a filter on a negated `Array.contains` (`Array.differenceWith` for a negated `Array.some` of a custom equivalence).',
    },
    messages: {
      arrayDifference: 'Take the elements of an array that another does not hold with `Array.difference(array, other)` (or `Array.difference(other)` in a pipe), not `Array.filter` with `!Array.contains(other, element)`.',
      arrayDifferenceWith:
        'Take the elements of an array that another does not hold, under a custom equivalence, with `Array.differenceWith(equivalence)(array, other)` from `effect`, not `Array.filter` with `!Array.some(other, (candidate) => equivalence(element, candidate))`. `differenceWith` compares elements of one type: where the arrays hold different types (entries against ids), map one onto the other first.',
    },
    type: 'suggestion',
  },
});
