import { Function, Match, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../../shared/lib/parentheses.ts';

/**
 * The fewest operands of a boolean expression that must be named.
 */
const OPERAND_LIMIT = 3;

/**
 * How many operands a tree of `&&`, `||` and `!` has: every expression that is none of those counts as one, so a
 * comparison or a call is an operand and `??` is not a join.
 */
const operandCount = (expression: ESTree.Expression): number => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('LogicalExpression', ({ left, operator, right }) => {
      return Match.value(operator).pipe(
        Match.when('??', Function.constant(1)),
        Match.orElse(() => {
          return operandCount(left) + operandCount(right);
        }),
      );
    }),
    Match.discriminator('type')('UnaryExpression', ({ argument, operator }) => {
      return Match.value(operator).pipe(
        Match.when('!', () => {
          return operandCount(argument);
        }),
        Match.orElse(Function.constant(1)),
      );
    }),
    Match.orElse(Function.constant(1)),
  );
};

/**
 * Whether an expression is a `&&` or `||` join.
 */
const isLogicalJoin = (expression: ESTree.Expression): boolean => {
  return expression.type === 'LogicalExpression' && expression.operator !== '??';
};

/**
 * Whether an expression is a `!` negation.
 */
const isNegation = (expression: ESTree.Expression): boolean => {
  return expression.type === 'UnaryExpression' && expression.operator === '!';
};

/**
 * Whether an expression is a `&&`/`||` join or a negation, which a single operand is not.
 */
const isBooleanJoin: Predicate.Predicate<ESTree.Expression> = pipe(isLogicalJoin, Predicate.or(isNegation));

/**
 * Reports an expression that joins at least three operands.
 */
const reportLong = (report: (node: ESTree.Expression) => void, expression: ESTree.Expression): void => {
  const unwrapped = unwrapParentheses(expression);

  if (isBooleanJoin(unwrapped) && operandCount(unwrapped) >= OPERAND_LIMIT) {
    report(unwrapped);
  }
};

/**
 * Rejects a boolean expression of three or more `&&`/`||`/`!` operands that is returned, is the body of an arrow
 * function or initializes a variable; each check becomes a small named `Predicate`, joined with `Predicate.and` or
 * `Predicate.or`. The test of an `if` or `while` is control flow and stays, as does an expression nested in a call or
 * an object. A tree counts its leaves, so `!(a && b)` has two operands and `a && (b || c)` has three.
 */
export const noLongBooleanExpression = defineRule({
  create: (context) => {
    /**
     * Reports a boolean expression to name.
     */
    const report = (node: ESTree.Expression): void => {
      context.report({
        messageId: 'name',
        node,
      });
    };

    return {
      ArrowFunctionExpression: (node) => {
        if (node.body.type !== 'BlockStatement') {
          reportLong(report, node.body);
        }
      },
      ReturnStatement: (node) => {
        if (Predicate.isNotNull(node.argument)) {
          reportLong(report, node.argument);
        }
      },
      VariableDeclarator: (node) => {
        if (Predicate.isNotNull(node.init)) {
          reportLong(report, node.init);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a boolean expression of three or more operands to be named Predicates joined with Predicate.and or Predicate.or.',
    },
    messages: {
      name: 'This boolean expression has three or more operands. Name each check as a small `Predicate.Predicate<A>` and join them with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or` from `effect`.',
    },
    type: 'suggestion',
  },
});
