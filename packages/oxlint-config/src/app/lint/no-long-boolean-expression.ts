import { Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { localConstExpression } from '../../shared/lib/const-initializers.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The fewest operands of a boolean expression that must be named.
 */
const OPERAND_LIMIT = 3;

/**
 * How deep into the tree an identifier is still followed to its binding, which ends a constant that refers to itself.
 */
const FOLLOW_LIMIT = 12;

/**
 * The expression a local `const` is bound to, as found for an identifier.
 */
type Resolve = (identifier: ESTree.IdentifierReference) => Option.Option<ESTree.Expression>;

/**
 * Whether an expression is the name of a binding.
 */
const isIdentifierReference = (expression: ESTree.Expression): expression is ESTree.IdentifierReference => {
  return expression.type === 'Identifier';
};

/**
 * Whether an expression is a `&&` or `||` join.
 */
const isLogicalJoin = (expression: ESTree.Expression): expression is ESTree.LogicalExpression => {
  return expression.type === 'LogicalExpression' && expression.operator !== '??';
};

/**
 * Whether an expression is a `!` negation.
 */
const isNegation = (expression: ESTree.Expression): expression is ESTree.UnaryExpression => {
  return expression.type === 'UnaryExpression' && expression.operator === '!';
};

/**
 * Whether an expression is a `&&`/`||` join or a negation, which a single operand is not.
 */
const isBooleanJoin: Predicate.Predicate<ESTree.Expression> = pipe(isLogicalJoin, Predicate.or(isNegation));

/**
 * The join a local `const` binds an identifier to, or the expression itself
 * when it is no such identifier or the bindings are followed too deep.
 */
const expandBinding = (resolve: Resolve, expression: ESTree.Expression, depth: number): ESTree.Expression => {
  return pipe(
    Option.liftPredicate(expression, isIdentifierReference),
    Option.filter(() => {
      return depth < FOLLOW_LIMIT;
    }),
    Option.flatMap(resolve),
    Option.map(unwrapParentheses),
    Option.filter(isLogicalJoin),
    Option.getOrElse(Function.constant(expression)),
  );
};

/**
 * How many operands a tree of `&&`, `||` and `!` has: every expression that is none of those counts as one, so a
 * comparison or a call is an operand and `??` is not a join. A local `const` bound to a `&&`/`||` join counts the
 * operands of that join, so splitting a chain over constants does not shorten it.
 */
const operandCount = (resolve: Resolve, expression: ESTree.Expression, depth: number): number => {
  return Match.value(expandBinding(resolve, unwrapParentheses(expression), depth)).pipe(
    Match.discriminator('type')('LogicalExpression', ({ left, operator, right }) => {
      return Match.value(operator).pipe(
        Match.when('??', Function.constant(1)),
        Match.orElse(() => {
          return operandCount(resolve, left, depth + 1) + operandCount(resolve, right, depth + 1);
        }),
      );
    }),
    Match.discriminator('type')('UnaryExpression', ({ argument, operator }) => {
      return Match.value(operator).pipe(
        Match.when('!', () => {
          return operandCount(resolve, argument, depth + 1);
        }),
        Match.orElse(Function.constant(1)),
      );
    }),
    Match.orElse(Function.constant(1)),
  );
};

/**
 * Reports an expression that joins at least three operands.
 */
const reportLong = (resolve: Resolve, report: (node: ESTree.Expression) => void, expression: ESTree.Expression): void => {
  const unwrapped = unwrapParentheses(expression);

  if (isBooleanJoin(unwrapped) && operandCount(resolve, unwrapped, 0) >= OPERAND_LIMIT) {
    report(unwrapped);
  }
};

/**
 * Rejects a boolean expression of three or more `&&`/`||`/`!` operands that is returned, is the body of an
 * arrow function or initializes a variable; each check becomes a small named `Predicate`, joined with
 * `Predicate.and` or `Predicate.or`. The test of an `if` or `while` is control flow and stays, as does an
 * expression nested in a call or an object. A tree counts its leaves, a comparison such as `b === c` being
 * one leaf, so `!(a && b)` has two operands and `a && (b || c)` has three. A local `const` bound to a
 * `&&`/`||` join counts its operands where it is used, so `const ok = a && b; return ok && c;` has three.
 */
export const noLongBooleanExpression = defineRule({
  create: (context) => {
    /**
     * The expression a local `const` is bound to.
     */
    const resolve: Resolve = (identifier) => {
      return localConstExpression(context.sourceCode, identifier);
    };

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
          reportLong(resolve, report, node.body);
        }
      },
      ReturnStatement: (node) => {
        if (Predicate.isNotNull(node.argument)) {
          reportLong(resolve, report, node.argument);
        }
      },
      VariableDeclarator: (node) => {
        if (Predicate.isNotNull(node.init)) {
          reportLong(resolve, report, node.init);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a boolean expression of three or more operands to be named Predicates joined with Predicate.and or Predicate.or.',
    },
    messages: {
      name: 'This boolean expression has three or more operands. The rule counts operands, not line length, so splitting the expression over lines (or the formatter joining it) changes nothing. Every leaf of the `&&`/`||`/`!` tree counts as one operand, a comparison (`a === b`) or a call included, and the limit is three. Name each check as a small `Predicate.Predicate<A>` and join them with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or` from `effect`. For a short guard that returns, the cheapest shape is an early-return `if` per check, or `Boolean.some([first, second, third])` from `effect` for checks joined by `||` (`Boolean.every([…])` for `&&`) when each check is a `boolean` value (they take an `Iterable<boolean>`, so a string, number or object operand fails the type check, and they evaluate every one).',
    },
    type: 'suggestion',
  },
});
