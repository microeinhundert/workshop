import { Array, Function, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { listContainsNode } from './node-types.ts';
import { returnedExpression } from './predicate-lambdas.ts';
import { isReferenceTo, type References } from './references.ts';
import { unwrapParentheses } from './typed-wrappers.ts';

/**
 * The calls whose callback is a predicate: `Array.some`, `Array.every`, `Option.exists` and `Option.filter`.
 */
const PREDICATE_TAKERS = ['Array.every', 'Array.some', 'Option.exists', 'Option.filter'];

/**
 * The calls that search a collection or an option with a predicate of their own.
 */
const SEARCHES = ['Array.every', 'Array.some', 'Option.exists'];

/**
 * The operands of a logical expression, through nested `&&` and `||`.
 */
const operandsOf = (expression: ESTree.Expression): readonly ESTree.Expression[] => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return [...operandsOf(left), ...operandsOf(right)];
    }),
    Match.orElse((operand) => {
      return [operand];
    }),
  );
};

/**
 * Whether an expression is a call of a search.
 */
const isSearch = (references: References, expression: ESTree.Node): boolean => {
  return expression.type === 'CallExpression' && isReferenceTo(references, expression.callee, SEARCHES);
};

/**
 * Whether an arrow function is the callback of a call that takes a predicate.
 */
const isPredicateCallback = (references: References, lambda: ESTree.ArrowFunctionExpression): boolean => {
  return Match.value(lambda.parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isReferenceTo(references, call.callee, PREDICATE_TAKERS) && listContainsNode(call.arguments, lambda);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an arrow function is a predicate whose logical body joins checks with another search nested in them, as in
 * `Array.some(items, (item) => item.ready && Option.exists(item.owner, isActive))`. Name each check as a predicate and
 * join them with `Predicate.and`/`or`, or search the flattened collection once.
 */
export const nestsSearch = (references: References, lambda: ESTree.ArrowFunctionExpression): boolean => {
  if (!isPredicateCallback(references, lambda)) {
    return false;
  }

  return Option.match(returnedExpression(lambda), {
    onNone: Function.constFalse,
    onSome: (expression) => {
      const operands = operandsOf(expression);

      return (
        Predicate.isTupleOfAtLeast(operands, 2) &&
        Array.some(operands, (operand) => {
          return isSearch(references, operand);
        })
      );
    },
  });
};
