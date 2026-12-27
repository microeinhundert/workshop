import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { localConstExpression } from '../const-initializers.ts';
import { enclosingBoundary } from '../function-boundary.ts';
import { listContainsNode } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { unwrapParentheses } from '../typed-wrappers.ts';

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
 * The expression an arrow function returns last: its expression body, or the argument of the final `return` of its
 * block, after any statements before it.
 */
const finalReturn = (lambda: ESTree.ArrowFunctionExpression): Option.Option<ESTree.Expression> => {
  return Match.value(lambda.body).pipe(
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return pipe(
        Array.last(body),
        Option.flatMap((statement) => {
          return Match.value(statement).pipe(
            Match.discriminator('type')('ReturnStatement', ({ argument }) => {
              return Option.fromNullishOr(argument);
            }),
            Match.orElse(Function.constant(Option.none<ESTree.Expression>())),
          );
        }),
      );
    }),
    Match.orElse((expression) => {
      return Option.some(expression);
    }),
  );
};

/**
 * Whether an operand is a call of a search, or a name that a `const` of the lambda's own body binds to one.
 */
const isSearch = (sourceCode: SourceCode, references: References, lambda: ESTree.ArrowFunctionExpression): Predicate.Predicate<ESTree.Expression> => {
  return (operand) => {
    const expression = Match.value(operand).pipe(
      Match.discriminator('type')('Identifier', (identifier) => {
        return pipe(
          localConstExpression(sourceCode, identifier),
          Option.filter((bound) => {
            return enclosingBoundary(bound) === lambda;
          }),
          Option.map(unwrapParentheses),
          Option.getOrElse(Function.constant(operand)),
        );
      }),
      Match.orElse((other) => {
        return other;
      }),
    );

    return expression.type === 'CallExpression' && isReferenceTo(references, expression.callee, SEARCHES);
  };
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
 * join them with `Predicate.and`/`or`, or search the flattened collection once. A search bound to a `const` of the
 * function and joined by name, as in `const builds = Option.exists(…); return installs || builds;`, counts as nested.
 */
export const nestsSearch = (sourceCode: SourceCode, references: References, lambda: ESTree.ArrowFunctionExpression): boolean => {
  if (!isPredicateCallback(references, lambda)) {
    return false;
  }

  return Option.match(finalReturn(lambda), {
    onNone: Function.constFalse,
    onSome: (expression) => {
      const operands = operandsOf(expression);

      return Predicate.isTupleOfAtLeast(operands, 2) && Array.some(operands, isSearch(sourceCode, references, lambda));
    },
  });
};
